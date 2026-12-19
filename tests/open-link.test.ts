import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../src/", import.meta.url);

test("every link goes through Pier's own opener, which checks the browser on Windows", () => {
  const direct = (readdirSync(root, { recursive: true }) as string[])
    .filter((file) => /\.tsx?$/.test(file))
    .filter((file) => {
      const code = readFileSync(new URL(file, root), "utf8");
      return (
        /\bopenUrl\b[^;]*plugin-opener/.test(code) ||
        /plugin-opener"\)\s*\.then\(\(\{ openUrl/.test(code)
      );
    })
    .map((file) => file.replaceAll("\\", "/"));
  // Steam's own steam:// links need the system opener.
  assert.deepEqual(direct.sort(), ["components/search/steam-store-search.tsx", "lib/open-link.ts"]);
});
