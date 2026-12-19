import assert from "node:assert/strict";
import test from "node:test";
import { nextSpoken, readingVoice, sortedDeviceVoices, writtenIn } from "@/lib/ebook/device-voice";

const voice = (name: string, lang: string, isDefault = false) => ({
  voiceURI: name,
  name,
  lang,
  default: isDefault,
});
const sentence = "The boat came in at dawn and nobody was there to meet it. ";

test("a long paragraph is read a sentence or two at a time, and nothing is left out", () => {
  const paragraphs = [sentence.repeat(9).trim(), "", "The end."];
  const said: string[] = [];
  let at: { index: number; offset: number } = { index: 0, offset: 0 };
  for (let piece = nextSpoken(paragraphs, at); piece; piece = nextSpoken(paragraphs, at)) {
    assert.ok(piece.text.length <= 320, `too long: ${piece.text.length}`);
    said.push(piece.text);
    at = piece.next;
  }
  assert.ok(said.length > 3);
  assert.equal(said.join(" ").replace(/\s+/g, " "), `${paragraphs[0]} The end.`);
});

test("reading starts in the middle of a paragraph and stops at the end of the chapter", () => {
  assert.equal(nextSpoken(["One. Two."], { index: 0, offset: 5 })?.text, "Two.");
  assert.equal(nextSpoken(["One."], { index: 1, offset: 0 }), null);
});

test("the voice fits the language of the book unless one was picked", () => {
  const voices = [
    voice("Alex", "en-US", true),
    voice("Bells", "es-ES"),
    voice("Mónica", "es-ES"),
    voice("Google español", "es-US"),
  ];
  assert.equal(readingVoice(voices, "", "es", "en-US")?.name, "Google español");
  assert.equal(readingVoice(voices, "Alex", "es", "en-US")?.name, "Alex");
  assert.equal(readingVoice(voices, "gone", "", "en-US")?.name, "Alex");
  assert.equal(readingVoice(voices, "", "ja", "en-US")?.name, "Alex");
  assert.equal(readingVoice([], "", "en", "en-US"), undefined);
});

test("joke voices come last in their language", () => {
  const names = sortedDeviceVoices([voice("Bahh", "en-US"), voice("Samantha", "en-US"), voice("Anna", "de-DE")]);
  assert.deepEqual(names.map((v) => v.name), ["Anna", "Samantha", "Bahh"]);
});

test("the language of a chapter is told from its text", () => {
  assert.equal(writtenIn(["Es que no sé qué me pasa, pero la casa está muy lejos y yo no quiero ir con ellos."]), "es");
  assert.equal(writtenIn(["12"]), "");
});
