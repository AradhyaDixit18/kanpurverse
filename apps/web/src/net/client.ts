"use client";
/** Compatibility facade for existing controllers. All gameplay now executes locally; no sockets or auth. */
import { CIVIC, civicGate } from "../game/civicSites";
import { bringRound, outside } from "../game/kerbside";
import { runtime } from "../game/playerStatus";
import {
  VEHICLE_SPAWNS,
  VEHICLE_HEIGHT,
  SPAWN_POINT,
  MISSIONS,
  chapterFor,
  storyUnlocked,
  sideMissionsOpen,
  FINALE_ID,
  newGameState,
  item,
  SHOPS,
  SHOP_SIZE,
  shopLocalToWorld,
  shopNear,
  VEHICLE_INFO,
  shopDeliveryPoint,
  type VehicleKind,
  type GameState,
  SHOP_ITEMS,
  NPCS,
  PAAN_VENDOR,
  STREET,
  levelFromXp,
  stepOf,
  byPresence,
  SPEAKERS,
  PROTAGONIST,
  type C2S,
  type PlayerSnapshot,
  type VehicleSnapshot,
  type AnimState,
} from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { readSoloSave, shelveSlot, writeSoloSave } from "../state/soloSave";
import { visualClock } from "../game/syncedClock";
import { npcPositions, party } from "../game/refs";
import { chatter, hush } from "../audio/chatter";
import { spawnLift } from "../game/characterPhysics";
import { forgive, resetLaw } from "../game/law";
export const WS_URL = "Local single-player";
export const remoteBuf = new Map<
  string,
  { t: number; p: [number, number, number]; ry: number; anim: string }[]
>();
export const vehicleBuf = new Map<
  string,
  {
    t: number;
    p: [number, number, number];
    q: [number, number, number, number];
    v: number;
  }[]
>();
export const vehicleCorrections = new Map<string, VehicleSnapshot>();
export const serverOffset = 0;
export const correction: { p: [number, number, number] | null; at: number; /** Set down somewhere new: turn her and the camera towards open ground. */ open?: boolean } = {
  p: null,
  at: 0,
};
class SoloSession {
  room = "solo";
  private timer?: ReturnType<typeof setInterval>;
  private consumeUntil = 0;
  private spitReady = false;
  private lastSpit = 0;
  private lastCheckpoint = 0;
  private position: [number, number, number] = [...SPAWN_POINT];
  private savedAt = 0;
  private time = 0.69;
  private stateSent = 0;
  private vehicleSent = 0;
  private vehicleStill = true;
  status() {
    return { wantOpen: !!this.timer, readyState: 1, retry: 0, room: "solo" };
  }
  connect(_room = "solo", fresh = false) {
    void _room;
    clearInterval(this.timer);
    const s = useStore.getState();
    if (fresh && !runtime.trial) shelveSlot();
    const save = fresh ? null : readSoloSave();
    this.position = save?.position ?? [...SPAWN_POINT];
    this.time = save?.worldTime ?? 0.69;
    this.spitReady = false;
    this.lastCheckpoint = 0;
    this.consumeUntil = 0;
    this.lastSpit = 0;
    const profile = save?.profile ?? {
      name: s.name || "Kanpuriya",
      appearance: s.appearance,
      lang: s.settings.lang,
      level: 1,
      xp: 0,
      coins: 200,
      missionsCompleted: [],
      unlocked: [],
      playtimeSec: 0,
      inventory: { gutka: 0 },
      civic: 100,
    };
    profile.name = s.name || profile.name; profile.appearance=s.appearance; profile.lang=s.settings.lang;
    const self: PlayerSnapshot = {
      id: "solo",
      name: profile.name,
      p: this.position,
      ry: 0,
      anim: "idle",
      appearance: profile.appearance,
      level: profile.level,
    };
    const vehicles: Record<string, VehicleSnapshot> = {};
    for (const v of VEHICLE_SPAWNS)
      vehicles[v.id] = {
        id: v.id,
        kind: v.kind,
        p: [v.p[0], VEHICLE_HEIGHT[v.kind] / 2 + 0.08, v.p[1]],
        q: [0, Math.sin(v.ry / 2), 0, Math.cos(v.ry / 2)],
        v: 0,
      };
    const savedGame = (save?.game as GameState | undefined) ?? newGameState();
    savedGame.boughtVehicles.forEach((kind, i) => { const v = ownedVehicleSnapshot(kind as VehicleKind, i); vehicles[v.id] = v; });
    for (const v of save?.parked ?? []) if (v.kind in VEHICLE_HEIGHT) vehicles[v.id] = { id: v.id, kind: v.kind as VehicleKind, p: v.p, q: v.q, v: 0, color: v.color, taken: true };
    const def = MISSIONS.find((m) => m.id === save?.mission?.id),
      m = save?.mission;
    const mission =
      def && m && m.index < def.checkpoints.length
        ? {
            def,
            index: m.index,
            startedAt:
              Date.now() -
              (def.timeLimitSec && m.remaining
                ? (def.timeLimitSec - m.remaining) * 1000
                : 0),
            status: "started" as const,
          }
        : undefined;
    visualClock.sync(this.time, performance.now(), true); resetLaw();
    correction.p = spawnLift(this.position); // saves taken on a platform/step load slightly above it and settle, never inside it
    correction.at = performance.now();
    s.set({
      screen: "play",
      loadStage: "done",
      profile,
      name: profile.name,
      appearance: profile.appearance,
      selfId: "solo",
      connected: true,
      players: { solo: self },
      vehicles,
      worldTime: this.time,
      mission,
      inVehicle: undefined,
      seat: undefined,
      vehicleTransition: undefined,
      paused: false,
      worldReady: false,
      missionResult: undefined,
      health: save?.health ?? 100,
      game: savedGame, cleared: [], dead: undefined, shop: undefined, previewOutfit: undefined, arrest: undefined, wanted: 0,
      ownedVehicles: save?.ownedVehicles ?? ["v_scooter_1"],
      collectibles: save?.collectibles ?? [],
      dialogue: undefined,
    });
    this.timer = setInterval(() => this.tick(), 250);
    if (!this.respawnBound && typeof window !== "undefined") { this.respawnBound = true; window.addEventListener("kv:respawn", () => this.respawn()); window.addEventListener("kv:release", () => this.release()); }
    this.savedAt = Date.now();
    s.toast(
      save
        ? tl("फिर से स्वागत है! कहानी वहीं से चालू।", "Welcome back! Picking up where you left off.")
        : tl("कानपुर में स्वागत है!", "Welcome to Kanpur!"),
    );
    this.save();
  }
  newGame() {
    this.connect("solo", true);
  }
  disconnect() {
    this.save();
    clearInterval(this.timer);
    this.timer = undefined;
    useStore.getState().set({ connected: false });
  }
  private storageWarned = false;
  private respawnBound = false;
  /** Wake up at City Hospital after a knock-out: bill paid from cash, full health, nothing else lost. */
  respawn() {
    const s = useStore.getState(); if (!s.profile || !s.dead) return; const bill = s.dead.bill; forgive();
    const h = shopNear("hospital", this.position[0], this.position[2]), [x, z] = shopLocalToWorld(h, 3.4, SHOP_SIZE.d / 2 + 4.2), p: [number, number, number] = [x, 0.4, z];
    this.position = p; correction.p = p; correction.at = performance.now(); correction.open = true;
    s.set({ dead: undefined, health: 100, inVehicle: undefined, seat: undefined, profile: { ...s.profile, coins: Math.max(0, s.profile.coins - bill) }, game: { ...s.game, stamina: 100, stats: { ...s.game.stats, deaths: s.game.stats.deaths + 1, spent: s.game.stats.spent + bill } } });
    const [hi, en] = outside(bringRound(x, z)); s.toast(tl(`सिटी हॉस्पिटल में होश आया। इलाज का बिल ₹${bill}।${hi}`, `You wake at City Hospital. Bill: ₹${bill}.${en}`), "error"); this.save();
  }
  /** Where she stands now, for what is about to ask. */
  place(p: [number, number, number]) { this.position = p; }
  /** Out of a vehicle that is still rolling at `v` m/s. */
  leave(p: [number, number, number], v: number) {
    const s = useStore.getState(), id = s.inVehicle; if (!id) return; const a = s.vehicles[id]; s.set({ vehicles: a ? { ...s.vehicles, [id]: { ...a, v, driver: undefined } } : s.vehicles, inVehicle: undefined, seat: undefined, vehicleTransition: undefined }); this.position = p; correction.p = p; correction.at = performance.now();
  }
  /** Out of the station house: the fine is paid, her rounds are gone, her things are hers again. */
  release() {
    const s = useStore.getState(); if (!s.profile || !s.arrest) return; const { fine } = s.arrest, [x, z] = nearestStationHouse(this.position[0], this.position[2]), p: [number, number, number] = [x, 0.4, z], items = Object.fromEntries(Object.entries(s.game.items).filter(([k]) => !k.startsWith("a_"))), clip = Object.fromEntries(Object.entries(s.game.clip).map(([k]) => [k, 0])); this.position = p; correction.p = p; correction.at = performance.now(); correction.open = true;
    s.set({ arrest: undefined, health: 100, inVehicle: undefined, seat: undefined, profile: { ...s.profile, coins: Math.max(0, s.profile.coins - fine) }, game: { ...s.game, items, clip, equipped: undefined, stamina: 100, stats: { ...s.game.stats, spent: s.game.stats.spent + fine } } }); forgive();
    const [hi, en] = outside(bringRound(x, z)); s.toast(tl(`थाने से छूटीं। जुर्माना ₹${fine}, गोलियाँ ज़ब्त।${hi}`, `Released from the police station. Fine: ₹${fine}; ammunition taken.${en}`), "error"); this.save();
  }
  /** Come out of a metro station: fare paid, standing at the entrance. */
  travel(to: [number, number], fare: number) {
    const s = useStore.getState(); if (!s.profile || s.inVehicle || s.profile.coins < fare) return false; const p: [number, number, number] = [to[0], 0.2, to[1]];
    this.position = p; correction.p = p; correction.at = performance.now(); correction.open = true; s.set({ profile: { ...s.profile, coins: s.profile.coins - fare } }); this.save(); return true;
  }
  /** Deliver a newly bought vehicle beside the showroom. */
  spawnOwned(kind: VehicleKind) { const s = useStore.getState(); const v = ownedVehicleSnapshot(kind, s.game.boughtVehicles.indexOf(kind)); s.set({ vehicles: { ...s.vehicles, [v.id]: v } }); }
  save() {
    const s = useStore.getState();
    if (!s.profile) return false; if (runtime.trial) return true;
    const m = s.mission;
    const saved = writeSoloSave({
      version: 2,
      game: s.game,
      savedAt: Date.now(),
      position: this.position,
      profile: {
        ...s.profile,
        inventory: s.profile.inventory ?? { gutka: 0 },
        civic: s.profile.civic ?? 100,
      },
      health: s.health,
      ownedVehicles: s.ownedVehicles,
      collectibles: s.collectibles,
      worldTime: this.time,
      parked: Object.values(s.vehicles).filter(v => v.taken).sort((a, b) => Math.hypot(a.p[0] - this.position[0], a.p[2] - this.position[2]) - Math.hypot(b.p[0] - this.position[0], b.p[2] - this.position[2])).slice(0, 4).map(v => ({ id: v.id, kind: v.kind, p: v.p, q: v.q, color: v.color })),
      mission: m
        ? {
            id: m.def.id,
            index: m.index,
            remaining: m.def.timeLimitSec
              ? Math.max(
                  1,
                  m.def.timeLimitSec - (Date.now() - m.startedAt) / 1000,
                )
              : undefined,
          }
        : undefined,
    });
    if (!saved && !this.storageWarned) { this.storageWarned=true; s.toast(tl("सेव नहीं हुआ, ब्राउज़र स्टोरेज बंद है।", "Not saved: browser storage is unavailable."), "error"); }
    if (saved) this.storageWarned=false;
    s.set({saveState:saved?"saved":"error",lastSavedAt:saved?Date.now():s.lastSavedAt});
    return saved;
  }
  /** Gameplay checkpoint recovery updates both save authority and physics together. */
  recoverCaper() {
    const s=useStore.getState(),m=s.mission;
    if(!m || m.def.id!=="laddoo_chakkar" || m.index!==2)return false;
    const p:[number,number,number]=[526.3,1,-291.3];
    this.position=p; correction.p=p; correction.at=performance.now();
    const vehicles={...s.vehicles};if(s.inVehicle&&vehicles[s.inVehicle])vehicles[s.inVehicle]={...vehicles[s.inVehicle],driver:undefined};
    s.set({players:s.players.solo?{solo:{...s.players.solo,p}}:s.players,health:Math.max(10,s.health-10),mission:{...m,index:1},inVehicle:undefined,seat:undefined,vehicleTransition:undefined,vehicles});
    s.toast(tl("पकड़े गए गुरु! दुकान वाले चेकपॉइंट से फिर करो।", "Caught! Retry from the shop checkpoint."),"error");this.save();return true;
  }
  private tick() {
    const s = useStore.getState();
    if (s.paused || s.dialogue || s.cutscene || s.credits || s.shop || s.metro || s.dead || s.arrest) {
      if (s.mission)
        s.set({
          mission: { ...s.mission, startedAt: s.mission.startedAt + 250 },
        });
      return;
    }
    this.time =
      s.settings.atmosphere === "day"
        ? 0.48
        : s.settings.atmosphere === "sunset"
          ? 0.727 // 17:27: sun about 9° up, long readable shadows (0.745 put it on the horizon and the street went flat)
          : s.settings.atmosphere === "night"
            ? 0.88
            : (this.time + 8 / 86400) % 1;
    visualClock.sync(this.time, performance.now());
    s.set({ worldTime: this.time });
    const m = s.mission;
    if (m) {
      if (
        m.def.timeLimitSec &&
        Date.now() - m.startedAt > m.def.timeLimitSec * 1000
      ) {
        s.set({
          mission: undefined,
          missionResult: { id: m.def.id, success: false, coins: 0, xp: 0 },
        });
        s.toast(tl("टाइम खतम! मिशन देने वाले से फिर शुरू करो।", "Time up! Restart from the mission giver."), "error");
        this.save();
      } else if (m.def.kind !== "photo") this.checkpoint();
    }
    if (Date.now() - this.savedAt > 5000) {
      this.savedAt = Date.now();
      // read afresh: a mission may have been finished a moment ago, in this very tick, and its reward must not be written over
      const { profile } = useStore.getState(); if (profile) s.set({ profile: { ...profile, playtimeSec: profile.playtimeSec + 5 } });
      this.save();
    }
  }
  /** The last scene is played on the ghat, in front of the big screen, after dark. */
  private toTheStage() {
    const p: [number, number, number] = [-293.5, 1.7, -1914.2], s = useStore.getState(), v = s.inVehicle ? s.vehicles[s.inVehicle] : null; this.position = p; correction.p = p; correction.at = performance.now(); this.time = 0.86; visualClock.sync(this.time, performance.now(), true);
    s.set({ inVehicle: undefined, seat: undefined, vehicleTransition: undefined, worldTime: this.time, vehicles: v ? { ...s.vehicles, [v.id]: { ...v, driver: undefined } } : s.vehicles }); party.until = performance.now() + 150_000;
  }
  /** Morning, or six hours on: she has slept. */
  wake(time: number) { this.time = time; visualClock.sync(time, performance.now(), true); useStore.getState().set({ worldTime: time }); }
  private checkpoint() {
    const s = useStore.getState(),
      m = s.mission;
    if (!m || Date.now() - this.lastCheckpoint < 900 || !byPresence(stepOf(m.def, m.index))) return;
    const p = m.def.checkpoints[m.index];
    if (
      !p ||
      Math.hypot(this.position[0] - p[0], this.position[2] - p[1]) >
        m.def.radius
    )
      return;
    if (m.def.needsVehicle && !s.inVehicle) return;
    if (m.def.enemies?.some(e => e.index === m.index) && !s.cleared.includes(`${m.def.id}:${m.index}`)) return;
    this.advance();
  }
  /** The task at checkpoint `index` of mission `id` is done (game/Stage.tsx). */
  finish(id: string, index: number) { const m = useStore.getState().mission; if (m?.def.id === id && m.index === index) this.advance(); }
  private advance() {
    const s = useStore.getState(), m = s.mission; if (!m) return; const step = stepOf(m.def, m.index);
    this.lastCheckpoint = Date.now();
    if (step.gift) { const g = grantItems(s.game, step.gift); if (!g.equipped) g.equipped = step.gift.find(i => item(i)?.kind === "weapon"); s.set({ game: g }); for (const g of step.gift) { const it = item(g); if (it) s.toast(tl(`मिला: ${it.nameHi}`, `Received: ${it.name}`), "reward"); } }
    if (m.index + 1 < m.def.checkpoints.length) {
      s.set({ mission: { ...m, index: m.index + 1 } });
      chatter(step.after); if (!step.after) s.toast(tl("बढ़िया! अगला काम", "Objective complete"));
    } else {
      const profile = useStore.getState().profile!;
      const first = !profile.missionsCompleted.includes(m.def.id);
      const xp =
        profile.xp +
        (first ? m.def.reward.xp : Math.round(m.def.reward.xp * 0.25));
      s.set({
        mission: undefined,
        missionResult: {
          id: m.def.id,
          success: true,
          coins: first
            ? m.def.reward.coins
            : Math.round(m.def.reward.coins * 0.25),
          xp: first ? m.def.reward.xp : Math.round(m.def.reward.xp * 0.25),
        },
        profile: {
          ...profile,
          xp,
          level: levelFromXp(xp),
          coins:
            profile.coins +
            (first
              ? m.def.reward.coins
              : Math.round(m.def.reward.coins * 0.25)),
          missionsCompleted: [
            ...new Set([...profile.missionsCompleted, m.def.id]),
          ],
        },
        game: first && m.def.rewardItems?.length ? grantItems(useStore.getState().game, m.def.rewardItems) : useStore.getState().game,
        cleared: s.cleared.filter(k => !k.startsWith(m.def.id + ":")),
        ownedVehicles:
          m.def.id === "laddoo_chakkar"
            ? [...new Set([...s.ownedVehicles, "v_hatch_1"])]
            : s.ownedVehicles,
      });
      forgive(); const ch = chapterFor(m.def.id);
      if (ch && first) hush(); else chatter(step.after);
      if (ch?.missionId === FINALE_ID) this.toTheStage();
      if (ch && first) s.set({ cutscene: { title: `${ch.titleHi} · ${ch.title}`, lines: [...(step.after ?? []).map(([who, hi, en]) => { const n = NPCS.find(p => p.id === who), o = SPEAKERS[who]; return who === "k" ? { speaker: PROTAGONIST.name, speakerHi: PROTAGONIST.nameHi, hi, en } : { speaker: n?.name ?? o?.en ?? "", speakerHi: n?.nameHi ?? o?.hi ?? "", hi, en }; }), ...ch.outro], i: 0, then: ch.missionId === FINALE_ID ? "credits" : undefined } });
      s.toast(
        tl(`मिशन पूरा · ${m.def.nameHi} +${first ? m.def.reward.coins : Math.round(m.def.reward.coins * 0.25)} 🪙`, `Mission complete · ${m.def.name} +${first ? m.def.reward.coins : Math.round(m.def.reward.coins * 0.25)} 🪙`),
        "reward",
      );
    }
    this.save();
  }
  sendState(p: [number, number, number], ry: number, anim: AnimState) {
    this.position = p;
    if (performance.now() - this.stateSent < 75) return;
    this.stateSent = performance.now();
    const s = useStore.getState(),
      self = s.players.solo;
    if (self) s.set({ players: { ...s.players, solo: { ...self, p, ry, anim } } });
  }
  sendVehicle(
    id: string,
    p: [number, number, number],
    q: [number, number, number, number],
    v: number,
  ) {
    // the live pose is in vehicleRuntime; the store only needs to know where it is a few times a second
    this.position = p;
    const now = performance.now(), still = Math.abs(v) < 0.4; if (now - this.vehicleSent < (still ? 90 : 220) && this.vehicleStill === still) return;
    this.vehicleSent = now; this.vehicleStill = still; const s = useStore.getState(), a = s.vehicles[id];
    if (a) s.set({ vehicles: { ...s.vehicles, [id]: { ...a, p, q, v } } });
  }
  send(m: C2S) {
    const s = useStore.getState(),
      profile = s.profile;
    if (!profile) return;
    const fail = (text: string) => {
      s.set({ vehicleTransition: undefined });
      s.toast(text, "error");
    };
    switch (m.t) {
      case "vehicle.enter": {
        const v = s.vehicles[m.id];
        if (
          !v ||
          Math.hypot(v.p[0] - this.position[0], v.p[2] - this.position[2]) > 6
        )
          return fail("गाड़ी के पास आओ।");
        const info = VEHICLE_INFO[v.kind];
        s.set({
          notice: { text: tl(`वाहन में प्रवेश किया: ${info.nameHi}`, `Entered: ${info.name}`), sub: tl(info.clsHi, info.cls), at: Date.now() },
          lastVehicle: m.id,
          vehicles: { ...s.vehicles, [m.id]: { ...v, driver: "solo" } },
          inVehicle: m.id,
          seat: "driver",
          vehicleTransition: undefined,
        });
        break;
      }
      case "vehicle.exit": {
        const id = s.inVehicle;
        if (!id || !m.p) return;
        const v = s.vehicles[id];
        if (Math.abs(v.v) > 1) return fail("पहले गाड़ी रोको।");
        s.set({
          vehicles: { ...s.vehicles, [id]: { ...v, driver: undefined } },
          inVehicle: undefined,
          seat: undefined,
          vehicleTransition: undefined,
        });
        this.position = m.p;
        correction.p = m.p;
        correction.at = performance.now();
        this.save();
        break;
      }
      case "mission.start": {
        const def = MISSIONS.find((d) => d.id === m.id);
        if (!def || s.mission) return; if (s.wanted) return fail(tl("पहिले पुलिस से पीछा छुड़ाओ।", "Lose the police first."));
        const chapter = chapterFor(m.id);
        if (chapter && !storyUnlocked(m.id, profile.missionsCompleted))
          return fail(`पहले पिछला अध्याय पूरा करो · Finish Chapter ${chapter.n - 1} first`);
        if (!chapter && !sideMissionsOpen(profile.missionsCompleted))
          return fail("पहले अध्याय 2 · LADDOO KA CHAKKAR पूरा करो।");
        const host = def.giver ? npcPositions.get(def.giver) : undefined; // whoever gives it may have walked on
        if (
          Math.hypot(
            def.start[0] - this.position[0],
            def.start[1] - this.position[2],
          ) > 12 && !(host && Math.hypot(host.x - this.position[0], host.z - this.position[2]) < 8)
        )
          return fail("मिशन के निशान तक आओ।");
        s.set({
          mission: { def, index: 0, startedAt: Date.now(), status: "started" },
        });
        if (chapter) s.set({ cutscene: { title: `अध्याय ${chapter.n} · ${chapter.titleHi} · ${chapter.title}`, lines: chapter.intro, i: 0 } });
        s.toast(chapter ? tl(`अध्याय ${chapter.n} शुरू`, `Chapter ${chapter.n} started`) : tl("मिशन शुरू", "Mission started"));
        this.save();
        break;
      }
      case "mission.checkpoint":
        this.checkpoint();
        break;
      case "mission.abandon":
        s.set({ mission: undefined });
        this.save();
        break;
      case "profile.update":
        s.set({
          profile: {
            ...profile,
            appearance: m.appearance ?? profile.appearance,
            lang: m.lang ?? profile.lang,
          },
        });
        this.save();
        break;
      case "shop.buy": {
        if (m.item === "gutka") {
          const vendor = NPCS.find((n) => n.id === PAAN_VENDOR)!;
          if (
            s.inVehicle ||
            Math.hypot(
              this.position[0] - vendor.path[0][0],
              this.position[2] - vendor.path[0][1],
            ) > 5
          )
            return fail("पान चाचा के पास आओ।");
          if (
            (profile.inventory?.gutka ?? 0) >= 30 ||
            profile.coins < STREET.price
          )
            return fail("झोला भरा या सिक्के कम।");
          s.set({
            profile: {
              ...profile,
              coins: profile.coins - STREET.price,
              inventory: { gutka: (profile.inventory?.gutka ?? 0) + 1 },
            },
          });
        } else {
          const it = SHOP_ITEMS.find((i) => i.id === m.item);
          if (
            !it ||
            profile.coins < it.price ||
            profile.unlocked.includes(it.id)
          )
            return fail("खरीद उपलब्ध नहीं।");
          s.set({
            profile: {
              ...profile,
              coins: profile.coins - it.price,
              unlocked: [...profile.unlocked, it.id],
            },
          });
        }
        this.save();
        break;
      }
      case "street.consume":
        if (
          s.inVehicle ||
          this.spitReady ||
          Date.now() < this.consumeUntil ||
          (profile.inventory?.gutka ?? 0) < 1
        )
          return fail("पहले पैकेट खरीदो या मौजूदा काम पूरा करो।");
        this.consumeUntil = Date.now() + STREET.consumeMs;
        this.spitReady = true;
        s.set({
          profile: {
            ...profile,
            inventory: { gutka: profile.inventory!.gutka - 1 },
          },
          streetAction: { action: "consume", at: performance.now() },
        });
        this.save();
        break;
      case "street.spit":
        if (
          s.inVehicle ||
          !this.spitReady ||
          Date.now() < this.consumeUntil ||
          Date.now() - this.lastSpit < STREET.spitCooldownMs
        )
          return fail("अभी तैयार नहीं।");
        this.spitReady = false;
        this.lastSpit = Date.now();
        s.set({
          profile: {
            ...profile,
            civic: Math.max(0, (profile.civic ?? 100) - STREET.penalty),
          },
          streetAction: { action: "spit", at: performance.now() },
        });
        this.save();
        break;
      case "emote":
        break;
      default:
        break;
    }
  }
}
/** The door of the nearest police station on the real map, a few steps out on the street side. */
export function nearestStationHouse(x: number, z: number): [number, number] {
  return CIVIC.filter(c => c.kind === "thana").map(c => civicGate(c).p).sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0];
}
export const net = new SoloSession();
if (typeof window !== "undefined")
  window.addEventListener("pagehide", () => net.save());

/** Story/mission rewards: weapons go to the arsenal (with a full clip), consumables and ammo stack. */
export function grantItems(game: GameState, ids: string[]): GameState {
  const g = structuredClone(game);
  for (const id of ids) { const it = item(id); if (!it) continue;
    if (it.kind === "weapon") { if (!g.weapons.includes(id)) g.weapons.push(id); if (it.weapon?.clip) g.clip[id] = it.weapon.clip; }
    else if (it.kind === "clothing") { if (!g.wardrobe.includes(id)) g.wardrobe.push(id); }
    else g.items[id] = (g.items[id] ?? 0) + (it.packOf ?? 1); }
  return g;
}

export function ownedVehicleSnapshot(kind: VehicleKind, i: number): VehicleSnapshot {
  const at = useStore.getState().shop, d = SHOPS.find(x => x.id === at && x.type === "dealership") ?? SHOPS.find(x => x.type === "dealership")!; const [x, z] = shopDeliveryPoint(d); const c = Math.cos(d.yaw), n = Math.sin(d.yaw);
  const ox = x + c * (Math.max(0, i) * 5.5), oz = z - n * (Math.max(0, i) * 5.5); const ry = d.yaw + Math.PI / 2;
  return { id: `own_${kind}`, kind, p: [ox, VEHICLE_HEIGHT[kind] / 2 + 0.08, oz], q: [0, Math.sin(ry / 2), 0, Math.cos(ry / 2)], v: 0 };
}
