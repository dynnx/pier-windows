import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// The Studio look paints the page. Without this the video plays behind a solid window (seen on Windows, 2026-12-19).
test("the page is see-through over the video on every desktop, Windows included", async () => {
  const hook = await readFile("src/views/player/hooks/use-mpv-embed.ts", "utf8");
  assert.match(hook, /isLinuxDesktop\(\) \|\| isMacDesktop\(\) \|\| isWindowsDesktop\(\)/);
  const css = await readFile("src/index.css", "utf8");
  assert.match(
    css,
    /html\[data-mpv-embed="1"\] body,\s*html\[data-mpv-embed="1"\] #root \{\s*background: transparent;/,
  );
});
