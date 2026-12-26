/**
 * Runs after every build. The city, the paint and the sounds are made in workers, where there is no page: code that asks for `window` works in
 * development and dies there without a sound once it is built, and the player gets a city without streets. So each built worker is started
 * here the way a browser would, without a page, and the map worker has to hand over a piece of Kanpur. If one cannot, the build fails.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), chunks = join(root, ".next", "static", "chunks");
const files = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
const all = files(chunks).filter(f => f.endsWith(".js")).map(f => ({ f, code: readFileSync(f, "utf8") })), ids = new Set(all.flatMap(({ code }) => [...code.matchAll(/new Worker\([^;]{0,60}?\.u\((\d+)\)/g)].map(m => m[1])));
const workers = [...ids].map(id => all.find(({ f }) => new RegExp(`[\\\\/]${id}[.-][^\\\\/]*$`).test(f))).filter(Boolean);
if (workers.length < 3) { console.error(`check-workers: found ${workers.length} workers in the build, expected three`); process.exit(1); }

/** Starts one worker; `ask` is sent to it, and it settles with what comes back or with what went wrong. */
async function start({ f, code }, ask) {
  const said = []; let hear = () => undefined; const self = { postMessage: m => { said.push(m); hear(); }, addEventListener() {}, removeEventListener() {}, close() {}, navigator: { hardwareConcurrency: 4 }, location: { href: "http://localhost/worker.js", origin: "http://localhost" }, console, performance, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, structuredClone, TextDecoder, TextEncoder, URL, Response, AbortController,
    fetch: async u => new Response(readFileSync(join(root, "public", String(u).replace(/^https?:\/\/[^/]+/, "")))) };
  self.self = self; self.globalThis = self; const box = vm.createContext(self); self.importScripts = (...l) => { for (const u of l) vm.runInContext(readFileSync(join(root, ".next", String(u).replace(/^.*\/_next\//, "")), "utf8"), box, { filename: u }); };
  vm.runInContext(code, box, { filename: f }); await self._N_E; if (typeof self.onmessage !== "function") throw new Error("it does not listen"); if (!ask) return said;
  const answer = new Promise((done, fail) => { const late = setTimeout(() => fail(new Error("no answer in 60 s")), 60000); hear = () => { const m = said.find(ask.want); if (m) { clearTimeout(late); done(m); } }; }); for (const m of ask.send) void self.onmessage({ data: m }); return answer;
}
let tiles = 0, bad = 0;
for (const w of workers) {
  const name = w.f.slice(chunks.length + 1), map = w.code.includes("kanpur.json") || w.code.includes("no map");
  try {
    const got = await start(w, map ? { send: [{ type: "start" }, { type: "tile", id: 1, key: "1,-1", close: true, size: 256 }], want: m => m && (m.type === "tile" || m.type === "failed") } : null);
    if (map) { if (got.type !== "tile" || !got.data) throw new Error("the map worker made no tile: " + (got.why ?? JSON.stringify(got).slice(0, 200))); tiles++; } console.log(`  worker ${name} ${map ? "builds the city" : "starts"}`);
  } catch (e) { bad++; console.error(`check-workers: ${name} cannot run in a worker: ${e?.stack ?? e}`); }
}
if (!tiles && !bad) { bad++; console.error("check-workers: no map worker among them"); }
process.exit(bad ? 1 : 0);
