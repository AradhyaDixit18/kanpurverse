import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

const web = resolve(__dirname, "../apps/web/src"), find = (p: string) => [p, p + ".ts", p + ".tsx", p + "/index.ts"].find(f => /\.\w+$/.test(f) && existsSync(f));
/** Everything a file brings along, and through whom. */
function along(entry: string) {
  const via = new Map<string, string | null>([[entry, null]]), todo = [entry]; while (todo.length) { const f = todo.pop()!; for (const m of readFileSync(f, "utf8").matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)";/gm)) { const g = find(resolve(dirname(f), m[1])); if (g && !via.has(g)) { via.set(g, f); todo.push(g); } } }
  return via;
}
describe("the workers", () => {
  it.each(["game/city.worker.ts", "game/paint.worker.ts", "audio/bank.worker.ts"])("%s brings nothing along that needs a page", entry => {
    const via = along(resolve(web, entry)); expect(via.size).toBeGreaterThan(1);
    for (const f of via.keys()) { const name = relative(web, f); if (!/^(state|ui|net)\//.test(name)) continue; let way = name; for (let p = via.get(f); p; p = via.get(p)) way = relative(web, p) + " > " + way; throw new Error("a worker has no page, but " + way); }
  });
});
