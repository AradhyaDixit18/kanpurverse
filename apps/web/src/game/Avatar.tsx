"use client";
/**
 * A person in the city, wherever one is needed. They are built when the player first comes near, one per frame at most, and from then on
 * only shown or hidden, so nobody's arrival stops the picture. Those with a name show it when she is close enough to talk.
 */
import { memo, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Appearance, AnimState } from "@kanpurverse/shared";
import { HumanAvatar } from "./HumanAvatar";
import { Boundary } from "./Boundary";
import { graphicsNow, useStore } from "../state/store";
export { SKIN, HAIR_COLORS, TOPS, BOTTOMS, SHOES } from "./avatarPalette";

export interface AvatarProps { appearance: Appearance; anim: AnimState; name?: string; scale?: number; nameColor?: string; speed?: number; protagonist?: boolean; outfit?: import("@kanpurverse/shared").Outfit; weapon?: string; kit?: import("./peopleKit").PersonKit; motion?: import("./bodyCues").BodyCues; ride?: import("./HumanAvatar").Ride; hold?: import("@kanpurverse/shared").Hold }
const _w = new THREE.Vector3(); let dressedAt = -1;
export const Avatar = memo(function Avatar(props: AvatarProps) {
  const root = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null), checkAt = useRef(0), [built, setBuilt] = useState(!!props.protagonist);
  useFrame(({ camera, clock }) => {
    const g = root.current, t = clock.elapsedTime; if (!g || props.protagonist || t < checkAt.current) return; g.getWorldPosition(_w); const d = camera.position.distanceTo(_w), reach = graphicsNow().people; checkAt.current = t + (d > reach + 60 ? 0.7 : 0.2);
    if (d < reach && !built) { if (dressedAt === t) checkAt.current = 0; else { dressedAt = t; setBuilt(true); } } else if (built && d > reach + 140) setBuilt(false); if (body.current) body.current.visible = d < reach;
  });
  return <group ref={root} scale={props.scale ?? 1}>{built && <Boundary name="human"><Suspense fallback={null}><group ref={body}><HumanAvatar appearance={props.appearance} anim={props.anim} speed={props.speed} protagonist={props.protagonist} outfit={props.outfit} weapon={props.weapon} kit={props.kit} motion={props.motion} ride={props.ride} hold={props.hold} /></group></Suspense></Boundary>}{props.name && built && <NameTag text={props.name} color={props.nameColor} />}</group>;
}, (a, b) => a.anim === b.anim && a.speed === b.speed && a.protagonist === b.protagonist && JSON.stringify(a.outfit) === JSON.stringify(b.outfit) && a.weapon === b.weapon && a.name === b.name && a.nameColor === b.nameColor && a.scale === b.scale && a.kit === b.kit && a.motion === b.motion && a.ride === b.ride && a.hold === b.hold && JSON.stringify(a.appearance) === JSON.stringify(b.appearance));

/** A name in plain letters that turns to the camera, comes up within a few paces and fades again. */
export function NameTag({ text, color = "#fff", y = 1.98, reach = 11 }: { text: string; color?: string; y?: number; reach?: number }) {
  const ref = useRef<THREE.Sprite>(null), tag = useMemo(() => {
    const c = document.createElement("canvas"), x = c.getContext("2d")!, font = "700 44px 'Mukta','Noto Sans Devanagari','Kohinoor Devanagari','Devanagari Sangam MN',Inter,system-ui,sans-serif", line = text.slice(0, 40); x.font = font; const w = Math.ceil(x.measureText(line).width) + 36; c.width = w; c.height = 76; x.font = font; x.textAlign = "center"; x.textBaseline = "middle"; x.shadowColor = "rgba(0,0,0,.9)"; x.shadowBlur = 10; x.lineWidth = 5; x.strokeStyle = "rgba(0,0,0,.55)"; x.strokeText(line, w / 2, 40); x.fillStyle = color; x.fillText(line, w / 2, 40);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; return { map, wide: w / 76 };
  }, [text, color]);
  useEffect(() => () => tag.map.dispose(), [tag]);
  useFrame(({ camera }) => { const s = ref.current; if (!s) return; if (useStore.getState().cutscene) { s.visible = false; return; } s.getWorldPosition(_w); const d = camera.position.distanceTo(_w), a = Math.min(1, Math.max(0, (reach - d) / 2.5)); s.visible = a > 0.01; if (!s.visible) return; (s.material as THREE.SpriteMaterial).opacity = a * 0.95; const h = 0.034 * Math.max(3, d) + 0.03; s.scale.set(h * tag.wide, h, 1); });
  return <sprite ref={ref} position={[0, y, 0]} visible={false} renderOrder={8}><spriteMaterial map={tag.map} transparent depthWrite={false} /></sprite>;
}
