import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const web = new URL("../apps/web/", import.meta.url).pathname;
const walk = (dir: string): string[] => readdirSync(dir).flatMap(n => { if (n === "node_modules" || n.startsWith(".")) return []; const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

describe("everything is made by code", () => {
  it("serves nothing but the two open maps", () => { expect(walk(join(web, "public")).map(p => p.slice(web.length)).sort()).toEqual(["public/geo/buildings.json", "public/geo/kanpur.json"]); });
  it("keeps pictures, models, fonts and recordings out of the source too", () => { const odd = [...walk(join(web, "src")), ...walk(join(web, "app"))].filter(p => !/\.(ts|tsx|css)$/.test(p)); expect(odd).toEqual([]); });
  it("never asks for one either", () => {
    const asks = /["'`(][^"'`()\s]*\.(png|jpe?g|webp|gif|avif|svg|hdr|exr|ktx2?|glb|gltf|fbx|obj|bin|mp3|ogg|wav|m4a|woff2?|ttf|otf)["'`)?]/i, found = [...walk(join(web, "src")), ...walk(join(web, "app"))].filter(p => asks.test(readFileSync(p, "utf8").replace(/\.png`/g, "` "))); expect(found).toEqual([]);
  });
});
