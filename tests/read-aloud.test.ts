import assert from "node:assert/strict";
import test from "node:test";

import {
  bookLanguage,
  ReadAloud,
  sentenceAt,
  voicesFor,
  wordMarks,
  type ReadAloudPlayer,
} from "../src/lib/ebook/read-aloud.ts";

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
const voice = (id: string) => ({
  id,
  locale: id.split("-").slice(0, 2).join("-"),
  gender: "Female",
  name: `Microsoft ${id.split("-")[2].replace("Neural", "")} Online (Natural)`,
});

test("a sentence is found by any place in it", () => {
  const text = "Mr. Darcy bowed. “Good day!” he said.  Then he left";
  const cut = (at: number) => {
    const { from, to } = sentenceAt(text, at);
    return text.slice(from, to);
  };
  assert.equal(cut(0), "Mr. Darcy bowed.");
  assert.equal(cut(12), "Mr. Darcy bowed.");
  assert.equal(cut(text.indexOf("Good")), "“Good day!”");
  assert.equal(cut(text.indexOf("  Then") + 1), "Then he left");
  assert.equal(cut(text.length - 1), "Then he left");
  assert.equal(sentenceAt("雨が降る。風も吹く。", 6).from, 5);
  assert.deepEqual(sentenceAt("", 0), { from: 0, to: 0 });
});

test("words are tied to their place, also in the middle of a paragraph", () => {
  const marks = wordMarks(
    [
      { index: 4, text: " the rest & more." },
      { index: 5, text: "The next one." },
    ],
    { index: 4, offset: 100 },
    ["the", "rest", "and", "more", "The", "next"].map((text, i) => ({
      offsetMs: i * 500,
      durationMs: 400,
      text,
    })),
  );
  assert.deepEqual(marks, [
    { at: 0, index: 4, offset: 101 },
    { at: 0.5, index: 4, offset: 105 },
    { at: 1.5, index: 4, offset: 112 },
    { at: 2, index: 5, offset: 0 },
    { at: 2.5, index: 5, offset: 4 },
  ]);
});

test("the voice fits the language of the book", () => {
  const all = ["de-AT-IngridNeural", "en-US-AnaNeural", "de-DE-KatjaNeural", "en-US-AvaNeural"].map(
    voice,
  );
  assert.equal(voicesFor(all, "de")[0].id, "de-DE-KatjaNeural");
  assert.equal(voicesFor(all, "en")[0].id, "en-US-AvaNeural");
  assert.equal(voicesFor(all, "fi")[0].id, "en-US-AvaNeural");
  assert.equal(bookLanguage("It was the best of times, it was the worst of times, and you"), "en");
  assert.equal(bookLanguage("Es war der Mann, der nicht ist, und das Haus war groß und alt"), "de");
  assert.equal(bookLanguage("メロスは激怒した。必ず、かの邪智暴虐の王を除かなければならぬ。"), "ja");
  assert.equal(bookLanguage("12"), null);
});

function rig(fail = 0) {
  const players: Array<ReadAloudPlayer & { paused: boolean }> = [];
  const asked: Array<{ text: string; voice: string }> = [];
  const seen: string[] = [];
  let left = fail;
  const reader = new ReadAloud(
    {
      status: (status) => seen.push(status),
      word: (at) => seen.push(`${at.index}:${at.offset}`),
      finished: () => seen.push("finished"),
    },
    async (_id, text, id) => {
      if (left-- > 0) throw new Error("no answer");
      asked.push({ text, voice: id });
      return { blob: new Blob(["x"]), boundaries: [] };
    },
    () => {
      const player = {
        src: "",
        currentTime: 0,
        playbackRate: 1,
        paused: true,
        play: async () => void (player.paused = false),
        pause: () => void (player.paused = true),
        onended: null,
        onerror: null,
        ontimeupdate: null,
      } as ReadAloudPlayer & { paused: boolean };
      players.push(player);
      return player;
    },
  );
  return { reader, players, asked, seen };
}
const lines = ["First line here.", "x".repeat(90), "Last one."];
const ava = { id: "en-US-AvaNeural", locale: "en-US" };

test("a chapter is read to its end, with the next pieces made ahead", async () => {
  const { reader, players, asked, seen } = rig();
  reader.start(lines, { index: 0, offset: 0 }, ava, 1.5);
  await tick();
  assert.equal(players.length, 1);
  assert.equal(players[0].playbackRate, 1.5);
  assert.ok(asked.length >= 2);
  while (reader.status === "reading") {
    players[players.length - 1].onended?.();
    await tick();
  }
  assert.equal(asked.map((one) => one.text).join(" ").replace(/\s+/g, " "), lines.join(" "));
  assert.deepEqual(seen.slice(-2), ["off", "finished"]);
});

test("pause holds, also while the voice is still being made", async () => {
  const { reader, players } = rig();
  reader.start(lines, { index: 0, offset: 0 }, ava, 1);
  reader.pause();
  await tick();
  assert.equal(reader.status, "paused");
  assert.equal(players[0].paused, true);
  reader.resume();
  assert.equal(reader.status, "reading");
  assert.equal(players[0].paused, false);
  reader.stop();
  assert.equal(players[0].paused, true);
  assert.equal(reader.status, "off");
});

test("another voice goes on from the same place", async () => {
  const { reader, players, asked } = rig();
  reader.start(lines, { index: 1, offset: 0 }, ava, 1);
  await tick();
  asked.length = 0;
  reader.useVoice({ id: "en-GB-SoniaNeural", locale: "en-GB" });
  await tick();
  assert.equal(players[0].paused, true);
  assert.equal(asked[0].voice, "en-GB-SoniaNeural");
  assert.ok(asked[0].text.startsWith("xxx"));
});

test("one failure is tried again, two in a row stop the reading and say so", async () => {
  const once = rig(1);
  once.reader.start(["Only this."], { index: 0, offset: 0 }, ava, 1);
  await tick();
  assert.equal(once.reader.status, "reading");
  const dead = rig(99);
  dead.reader.start(lines, { index: 0, offset: 0 }, ava, 1);
  await tick();
  assert.equal(dead.reader.status, "failed");
});
