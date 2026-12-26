"use client";
/**
 * Films the story. While a cutscene runs, the people who speak in it stand round her, the camera cuts to whoever is talking, over the
 * other's shoulder, and drifts in a little as the line goes on; narration gets a wide, slow view of the street.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import * as THREE from "three";
import { NPCS, PROTAGONIST, SPEAKERS, type CutsceneLine } from "@kanpurverse/shared";
import { useStore } from "../state/store";
import { npcPositions, party, playerMotion, playerPos, playerYaw } from "./refs";
import { useLamp } from "./lampPool";
import { nightFactor } from "./NightLights";
import { insideBuilding } from "./roads";
import { Person, useHeight, type P2 } from "./stageKit";
import { stage } from "./stage";
import { mannerOf } from "./manner";

const HERS = new Set<string>([PROTAGONIST.name, SPEAKERS.k.en]);
const idOf = (name: string) => NPCS.find(n => n.name === name)?.id ?? Object.entries(SPEAKERS).find(([, s]) => s.en === name)?.[0] ?? null;
/** Calls and voices from elsewhere are not in the picture. */
const onPhone = (l: CutsceneLine) => /^\((फ़ोन|वायरलेस|on the)/.test(l.hi) || /^\(on the/.test(l.en);
const hers = { n: 0 };
interface Standin { who: string; p: P2; y: number; yaw: number }
const _head = new THREE.Vector3(), _eye = new THREE.Vector3(), _to = new THREE.Vector3(), _dir = new THREE.Vector3();
/** Ways to frame each kind of shot, best first; mirrored on every other line. Over a shoulder: how far off and how far aside. Her face and the wide view: from which side. */
const SHOULDER: P2[] = [[2.45, 0.5], [2.45, -0.5], [1.55, 0.62], [1.55, -0.62], [1.35, 0.1]], CLOSE = [0.42, -0.42, 0.95, -0.95, 1.5], WIDE = [0.5, -0.5, 1.4, -1.4, 2.5];
/** How much of a head stands between the lens and the face it is meant for: 0 when none does. */
function inTheWay(eye: THREE.Vector3, face: THREE.Vector3, x: number, y: number, z: number, room: number) {
  const dx = face.x - eye.x, dy = face.y - eye.y, dz = face.z - eye.z, l2 = dx * dx + dy * dy + dz * dz || 1, t = ((x - eye.x) * dx + (y - eye.y) * dy + (z - eye.z) * dz) / l2, near = Math.hypot(x - eye.x, y - eye.y, z - eye.z); if (near < 0.7) return 4; if (t < 0.02 || t > 0.93) return 0;
  return Math.max(0, room - Math.hypot(x - eye.x - dx * t, y - eye.y - dy * t, z - eye.z - dz * t)) * 20;
}

export function Director() {
  const cut = useStore(s => s.cutscene), lines = cut?.lines, height = useHeight(), { world, rapier } = useRapier(), [extras, setExtras] = useState<Standin[]>([]), shot = useRef({ line: -1, t: 0, from: 0, pick: 0 }), leaving = useRef<{ t: number; room: number } | null>(null), film = useLamp(() => ({ x: 0, y: 2, z: 0, color: "#ffdcb0", power: 0, reach: 7 }), []);
  const wanted = useMemo(() => [...new Set((lines ?? []).filter(l => l.speaker && !HERS.has(l.speaker) && !onPhone(l)).map(l => idOf(l.speaker)).filter((v): v is string => !!v))], [lines]);
  useEffect(() => {
    if (!lines) { setExtras([]); stage.face = null; stage.says = undefined; playerMotion.idle = undefined; return; } shot.current = { line: -1, t: 0, from: playerYaw.v, pick: 0 }; const s = useStore.getState(); if (s.inVehicle) { setExtras([]); return; }
    const near = wanted.map(who => ({ who, p: npcPositions.get(who) })).filter(o => o.p && Math.hypot(o.p.x - playerPos.x, o.p.z - playerPos.z) < 9), away = wanted.filter(w => !near.some(n => n.who === w)), base = near[0]?.p ? Math.atan2(near[0].p.x - playerPos.x, near[0].p.z - playerPos.z) : playerYaw.v, out: Standin[] = [], slots = near.length ? [0.75, -0.75, 1.35, -1.35] : [0.28, -0.42, 0.95, -1.05, 1.6];
    for (const who of away.slice(0, 4)) for (const a of slots) { const x = playerPos.x + Math.sin(base + a) * 2.15, z = playerPos.z + Math.cos(base + a) * 2.15; if (insideBuilding(x, z, 0.4) || out.some(o => Math.hypot(o.p[0] - x, o.p[1] - z) < 0.9)) continue; const y = height(x, z, playerPos.y + 1.6); if (Math.abs(y - playerPos.y) > 0.7) continue; out.push({ who, p: [x, z], y, yaw: Math.atan2(playerPos.x - x, playerPos.z - z) }); break; }
    setExtras(out); stage.face = base;
  }, [lines, wanted, height]);
  useFrame(({ camera }, raw) => {
    const s = useStore.getState(), c = s.cutscene; film.urgent = !!c; if (!c) { film.power = 0; if (s.credits && !s.inVehicle) farewell(camera as THREE.PerspectiveCamera, Math.min(raw, 0.1)); else leaving.current = null; return; } const dt = Math.min(raw, 0.1), q = shot.current, l = c.lines[c.i], cam = camera as THREE.PerspectiveCamera; const fresh = q.line !== c.i; if (fresh) { q.line = c.i; q.t = 0; } q.t += dt; if (!l) return;
    const mine = HERS.has(l.speaker), id = mine || !l.speaker || onPhone(l) ? null : idOf(l.speaker), live = id ? npcPositions.get(id) : undefined, stand = extras.find(e => e.who === id), at = stand ? { x: stand.p[0], y: stand.y, z: stand.p[1] } : live && Math.hypot(live.x - playerPos.x, live.z - playerPos.z) < 9 ? { x: live.x, y: playerPos.y, z: live.z } : null;
    if (fresh) { const m = mine && !onPhone(l) ? mannerOf(l.hi, c.i) : null; stage.says = m?.loop; if (m?.act && !s.inVehicle) playerMotion.act = { id: 130000 + ++hers.n, clip: m.act, rate: 1, blend: 0.22 }; } if (at) stage.face = Math.atan2(at.x - playerPos.x, at.z - playerPos.z); const side = c.i % 2 ? 1 : -1, ease = 1 - Math.exp(-q.t * 0.5); let fov = 34; const sky = !s.inVehicle && performance.now() < party.until && /मेला चलेगा|कानपुर की कहानी अभी/.test(l.hi);
    if (sky) { // everyone's backs, the river and what is going off above it
      const a = Math.atan2(playerPos.x + 262, playerPos.z + 2010); _head.set(playerPos.x - Math.sin(a) * 30, playerPos.y + 15 + q.t * 0.5, playerPos.z - Math.cos(a) * 30); _eye.set(playerPos.x + Math.sin(a) * 7.5, playerPos.y + 1.5, playerPos.z + Math.cos(a) * 7.5); fov = 62; }
    else if (s.inVehicle) { const a = playerYaw.v + 2.4 + c.i * 1.1 + q.t * 0.03; _head.set(playerPos.x, playerPos.y + 0.9, playerPos.z); _eye.set(playerPos.x + Math.sin(a) * 7.5, playerPos.y + 1.7, playerPos.z + Math.cos(a) * 7.5); fov = 44; }
    else {
      const f = stage.face ?? playerYaw.v; if (at) { _head.set(at.x, at.y + 1.52, at.z); _dir.set(playerPos.x - at.x, 0, playerPos.z - at.z).normalize(); } else _head.set(playerPos.x, playerPos.y + (l.speaker ? 1.5 : 1.7), playerPos.z);
      // over her shoulder at whoever speaks; on her face, from where the others stand; or a slow look at the whole scene
      const frame = (k: number, e: number) => { if (at) { const [far, off] = SHOULDER[k]; _eye.copy(_head).addScaledVector(_dir, far - 0.22 * e); _eye.x += _dir.z * off * side; _eye.z -= _dir.x * off * side; _eye.y = at.y + 1.62; return; } const wide = !l.speaker, a = wide ? q.from + Math.PI + WIDE[k] + q.t * 0.045 * side : f + CLOSE[k] * side, far = wide ? 7.4 - e : 1.75 - 0.2 * e; _eye.set(playerPos.x + Math.sin(a) * far, playerPos.y + (wide ? 2.4 + q.t * 0.05 : 1.56), playerPos.z + Math.cos(a) * far); };
      if (fresh) { let best = -Infinity; for (let k = 0; k < 5; k++) { frame(k, 0); let score = -k * 0.35; _to.copy(_eye).sub(_head); const d = _to.length(); _to.normalize(); const wall = world.castRay(new rapier.Ray(_head, _to), d + 0.2, true, rapier.QueryFilterFlags.ONLY_FIXED); if (wall) score -= 7 * (1 - wall.timeOfImpact / (d + 0.2)) + 1; for (const e of extras) if (e.who !== id) score -= inTheWay(_eye, _head, e.p[0], e.y + 1.5, e.p[1], 0.45); for (const [who, n] of npcPositions) if (who !== id && Math.hypot(n.x - playerPos.x, n.z - playerPos.z) < 9) score -= inTheWay(_eye, _head, n.x, playerPos.y + 1.5, n.z, 0.45); if (at) score -= inTheWay(_eye, _head, playerPos.x, playerPos.y + 1.5, playerPos.z, 0.3); if (score > best) { best = score; q.pick = k; } } }
      frame(q.pick, ease); fov = at ? 34 : l.speaker ? 36 : 50; }
    // a little warm light on the face after dark, from beside the lens
    film.x = _eye.x * 0.6 + _head.x * 0.4 + (_eye.z - _head.z) * 0.45; film.z = _eye.z * 0.6 + _head.z * 0.4 - (_eye.x - _head.x) * 0.45; film.y = _head.y + 0.55; film.power = sky ? 0 : nightFactor() * 9;
    _to.copy(_eye).sub(_head); const d = _to.length(); _to.normalize(); const hit = sky ? null : world.castRay(new rapier.Ray(_head, _to), d + 0.2, true, rapier.QueryFilterFlags.ONLY_FIXED); if (hit && hit.timeOfImpact < d + 0.15) _eye.copy(_head).addScaledVector(_to, Math.max(0.7, hit.timeOfImpact - 0.2));
    cam.position.copy(_eye); if (!s.settings.reduceMotion) { cam.position.y += Math.sin(q.t * 0.9) * 0.008; cam.position.x += Math.sin(q.t * 0.7 + 1) * 0.006; } cam.up.set(0, 1, 0); cam.lookAt(_head); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  });
  /** While the names go by the lens draws back and up from the ghat, as far as the houses behind it leave room. */
  function farewell(cam: THREE.PerspectiveCamera, dt: number) {
    const a = Math.atan2(playerPos.x + 262, playerPos.z + 2010), at = (k: number) => _eye.set(playerPos.x + Math.sin(a) * (7.5 + 24 * k), playerPos.y + 1.5 + 17 * k, playerPos.z + Math.cos(a) * (7.5 + 24 * k)); let q = leaving.current;
    if (!q) { q = leaving.current = { t: 0, room: 0.12 }; for (let k = 0.1; k <= 1.001; k += 0.06) { _head.set(playerPos.x, playerPos.y + 2.2, playerPos.z); _to.copy(at(k)).sub(_head); const d = _to.length(); if (world.castRay(new rapier.Ray(_head, _to.normalize()), d + 2.5, true, rapier.QueryFilterFlags.ONLY_FIXED)) break; q.room = k; } }
    q.t += dt; const u = Math.min(1, q.t / 32), k = u * u * (3 - 2 * u) * q.room; at(k); _head.set(playerPos.x - Math.sin(a) * 34, playerPos.y + 13 - 7 * k + Math.sin(q.t * 0.11) * 0.8, playerPos.z - Math.cos(a) * 34); cam.position.copy(_eye); cam.up.set(0, 1, 0); cam.lookAt(_head); if (Math.abs(cam.fov - 60) > 0.01) { cam.fov = 60; cam.updateProjectionMatrix(); }
  }
  const speaker = cut?.lines[cut.i]?.speaker, talking = speaker ? idOf(speaker) : null;
  return <>{extras.map(e => <Person key={e.who} who={e.who} p={e.p} y={e.y} yaw={e.yaw} watch={false} tag={false} says={talking === e.who ? cut!.lines[cut!.i].hi : ""} />)}</>;
}
