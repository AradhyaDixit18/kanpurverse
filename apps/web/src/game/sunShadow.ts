/**
 * How the sun's shadows are read. Near the player they are sharp where a thing touches the ground and soften with the distance it stands
 * from its shadow, as real ones do: a few looks into the map find how far off the thing is, and that sets how wide the edge is blurred.
 * Further out a second, coarser map of nothing but buildings takes over; it is drawn afresh only every few dozen metres. The second map
 * belongs to a lamp without light (Sky.tsx), so the shading leaves that lamp out altogether. What faces away from the sun is not asked
 * whether it stands in a shadow; skin and hair (faceArt.ts) take a little light from just past the edge, so the line is drawn there. Leaves
 * define QUICK_SUN: among a thousand of them nobody can see how soft the edge of a shadow is.
 */
import * as THREE from "three";

const C = THREE.ShaderChunk, MARK = "citySun";
export const CITY_SUN = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  float sunHit( sampler2D map, vec2 uv, float z ) { return step( z, unpackRGBAToDepth( texture2D( map, uv ) ) ); }
  /** Four looks, blended: cheap and smooth. */
  float sunQuad( sampler2D map, vec2 size, vec3 p ) { vec2 q = p.xy * size - 0.5, f = fract( q ), b = ( floor( q ) + 0.5 ) / size, t = 1.0 / size; return mix( mix( sunHit( map, b, p.z ), sunHit( map, b + vec2( t.x, 0.0 ), p.z ), f.x ), mix( sunHit( map, b + vec2( 0.0, t.y ), p.z ), sunHit( map, b + t, p.z ), f.x ), f.y ); }
  float sunSoft( sampler2D map, vec2 size, vec3 p, float metres, float wide ) {
    float a = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); vec2 d = vec2( cos( a ), sin( a ) ), t = 1.0 / size; const mat2 turn = mat2( -0.7373688, 0.6754903, -0.6754903, -0.7373688 ); float sum = 0.0, n = 0.0;
    for ( int i = 0; i < 5; i ++ ) { d = turn * d; float z = unpackRGBAToDepth( texture2D( map, p.xy + d * sqrt( ( float( i ) + 0.6 ) / 5.0 ) * 5.0 * t ) ); if ( z < p.z ) { sum += z; n += 1.0; } }
    if ( n < 0.5 ) return 1.0; float gap = ( p.z - sum / n ) * metres, r = clamp( gap * 0.03 / wide, 0.9, 5.0 ), s = 0.0; if ( n > 4.5 && gap > 0.6 && r < 1.6 ) return 0.0;
    for ( int i = 0; i < 9; i ++ ) { d = turn * d; s += sunHit( map, p.xy + d * sqrt( ( float( i ) + 0.5 ) / 9.0 ) * r * t, p.z ); } return s / 9.0;
  }
  float citySun() {
    vec3 p = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w; vec2 e = abs( p.xy - 0.5 ); float edge = smoothstep( 0.42, 0.492, max( e.x, e.y ) ), near = 1.0, far = 1.0; p.z += directionalLightShadows[ 0 ].shadowBias;
    if ( edge < 1.0 && p.z < 1.0 ) {
      #if defined( SHADOWMAP_TYPE_PCF_SOFT ) && ! defined( QUICK_SUN )
        near = sunSoft( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, p, 459.5, directionalLightShadows[ 0 ].shadowRadius );
      #else
        near = sunQuad( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, p );
      #endif
    }
    #if NUM_DIR_LIGHT_SHADOWS > 1
    if ( edge > 0.0 ) { vec3 q = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w; q.z += directionalLightShadows[ 1 ].shadowBias; vec2 o = abs( q.xy - 0.5 ); float out1 = max( o.x, o.y ); if ( out1 < 0.497 && q.z < 1.0 ) far = mix( sunQuad( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, q ), 1.0, smoothstep( 0.44, 0.496, out1 ) ); }
    #endif
    return mix( near, far, edge );
  }
#endif`;
const LINE = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/, CALL = /(getDirectionalLightInfo\( directionalLight, directLight \);[\s\S]*?)(RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);)/;
/** Teach every material about it, once, before any is compiled. Leaves three.js as it is if its shaders no longer look the way we expect. */
export function teachShadows() {
  if (C.shadowmap_pars_fragment.includes(MARK)) return true; if (!LINE.test(C.lights_fragment_begin) || !CALL.test(C.lights_fragment_begin)) { console.warn("shadow shader has changed; plain shadows are used"); return false; }
  C.shadowmap_pars_fragment += "\n" + CITY_SUN; C.lights_fragment_begin = C.lights_fragment_begin.replace(LINE, "\n\t\t#if UNROLLED_LOOP_INDEX == 0\n\t\tif ( receiveShadow && dot( geometryNormal, directLight.direction ) > - 0.26 ) directLight.color *= citySun();\n\t\t#endif").replace(CALL, (_, a: string, b: string) => `${a}\n\t\t#if ! defined( USE_SHADOWMAP ) || UNROLLED_LOOP_INDEX == 0 || UNROLLED_LOOP_INDEX >= NUM_DIR_LIGHT_SHADOWS\n\t\tif ( dot( geometryNormal, directLight.direction ) > - 0.26 ) ${b}\n\t\t#endif`); return true;
}
export const taught = teachShadows();

/** Only things marked `userData.wide` are drawn into the far map: whole streets of walls, landmarks and the metro line, never people or pots. */
export class WideOnly extends THREE.Frustum { intersectsObject(o: THREE.Object3D) { return o.userData.wide === true && super.intersectsObject(o); } }
