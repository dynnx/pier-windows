import assert from "node:assert/strict";
import test from "node:test";
import {
  isStrongJump,
  jumpKinds,
  mergeJump,
  rankJump,
  scoreJump,
  stepJump,
  type JumpAccess,
  type JumpKind,
  type JumpRow,
} from "../src/lib/jump/jump-rank";

const row = (kind: JumpKind, label: string, extra: Partial<JumpRow> = {}): JumpRow => ({
  id: `${kind}:${label}`,
  kind,
  label,
  ...extra,
});
const labels = (rows: JumpRow[]) => rows.map((r) => r.label);

test("a full name beats a first word, which beats a word inside", () => {
  const rows = [
    row("movie", "The Last Dune"),
    row("movie", "Dune: Part Two"),
    row("movie", "Dune"),
    row("movie", "Sand dunes"),
  ];
  assert.deepEqual(labels(rankJump("dune", rows)), [
    "Dune",
    "Dune: Part Two",
    "The Last Dune",
    "Sand dunes",
  ]);
});

test("accents, capitals and punctuation do not matter, and other alphabets match", () => {
  assert.ok(scoreJump("amelie", row("movie", "Amélie")) >= 100);
  assert.ok(scoreJump("spider man", row("movie", "Spider-Man")) >= 100);
  assert.ok(scoreJump("наст", row("page", "Настройки")) >= 80);
  assert.ok(scoreJump("設定", row("page", "設定")) >= 100);
  assert.equal(scoreJump("!?", row("page", "Home")), 0);
});

test("two letters never match the middle of a word", () => {
  assert.equal(scoreJump("om", row("page", "Home")), 0);
  assert.ok(scoreJump("ome", row("page", "Home")) > 0);
});

test("a page wins over a setting that is called the same", () => {
  const rows = [row("setting", "Library"), row("page", "Library")];
  assert.equal(rankJump("library", rows)[0].kind, "page");
});

test("other words find a row but count less than its name", () => {
  const byWord = row("setting", "Theme", { words: ["colors"] });
  assert.ok(scoreJump("colors", byWord) > 0);
  assert.ok(scoreJump("colors", byWord) < scoreJump("colors", row("setting", "Colors")));
  assert.ok(scoreJump("lakers", row("channel", "Spectrum", { found: true })) > 0);
  assert.equal(isStrongJump("lakers", row("channel", "Spectrum", { found: true })), false);
});

test("no kind crowds out the others, and nothing is listed twice", () => {
  const settings = Array.from({ length: 20 }, (_, n) => row("setting", `Sound ${n}`));
  const ranked = rankJump("sound", [
    ...settings,
    row("movie", "The Sound"),
    row("movie", "The Sound"),
  ]);
  assert.equal(ranked.filter((r) => r.kind === "setting").length, 4);
  assert.equal(ranked.filter((r) => r.kind === "movie").length, 1);
});

test("late answers never move the rows that are pinned", () => {
  const local = [row("page", "Interface"), row("setting", "Interface size")];
  const shown = rankJump("inter", local);
  const late = [...local, row("movie", "Inter"), row("show", "Interview")];
  const merged = mergeJump("inter", shown, late, shown.length);
  assert.deepEqual(labels(merged).slice(0, 2), labels(shown));
  assert.deepEqual(labels(merged).slice(2), ["Inter", "Interview"]);
  const again = mergeJump("inter", merged, [...late, row("anime", "Inter X")], 3);
  assert.deepEqual(labels(again).slice(0, 3), labels(merged).slice(0, 3));
});

test("a pinned row stays when its source drops it, and counts to its limit", () => {
  const shown = [row("team", "A one"), row("team", "A two"), row("team", "A three")];
  const merged = mergeJump("a", shown, [row("team", "A four")], 3);
  assert.deepEqual(labels(merged), ["A one", "A two", "A three"]);
});

const access = (extra: Partial<JumpAccess> = {}): JumpAccess => ({
  kid: false,
  locked: false,
  pages: new Set(["home", "settings", "live", "sports", "manga", "ebook"]),
  hiddenTabs: {},
  hideContent: {},
  ...extra,
});

test("a kid profile is offered nothing", () => {
  assert.equal(jumpKinds(access({ kid: true })).size, 0);
});

test("a locked page takes its settings, channels, teams and titles along", () => {
  const kinds = jumpKinds(
    access({
      locked: true,
      pages: new Set(["home"]),
      hiddenTabs: { movies: true, shows: true, anime: true, liveTv: true },
    }),
  );
  assert.deepEqual([...kinds], ["page", "action"]);
  const some = jumpKinds(access({ locked: true, hiddenTabs: { movies: true } }));
  assert.equal(some.has("movie"), false);
  assert.equal(some.has("show"), true);
});

test("anime that is turned off stays away", () => {
  assert.equal(jumpKinds(access({ hideContent: { anime: true } })).has("anime"), false);
  assert.equal(jumpKinds(access()).has("anime"), true);
});

test("the arrows go round", () => {
  assert.equal(stepJump(3, 2, 1), 0);
  assert.equal(stepJump(3, 0, -1), 2);
  assert.equal(stepJump(0, -1, 1), -1);
  assert.equal(stepJump(3, -1, 1), 0);
});
