import assert from "node:assert/strict";
import test from "node:test";
import { linkIsGone, nextInQueue, plainProblem } from "../src/lib/download/tv-queue.ts";

type Item = Parameters<typeof nextInQueue>[0] extends Iterable<infer T> ? T : never;
const item = (id: string, startedAt: number, over: Partial<Item> = {}) =>
  ({ id, startedAt, status: "downloading", kind: "video", waiting: "queue", ...over }) as Item;

test("the oldest waiting video is saved first", () => {
  assert.equal(nextInQueue([item("b", 2), item("a", 1)])?.id, "a");
});

test("something new goes before what could not go on", () => {
  assert.equal(nextInQueue([item("a", 1, { waiting: "network" }), item("b", 2)])?.id, "b");
  assert.equal(nextInQueue([item("a", 1, { waiting: "network" })])?.id, "a");
});

test("books, finished videos and ones held by the player are left alone", () => {
  const items = [
    item("book", 1, { kind: "ebook" }),
    item("done", 2, { status: "done" }),
    item("held", 3, { waiting: "playing" }),
    item("running", 4, { waiting: undefined }),
  ];
  assert.equal(nextInQueue(items), null);
});

test("a link that is gone is told apart from a server that is busy", () => {
  assert.equal(linkIsGone("HTTP 404 Not Found"), true);
  assert.equal(linkIsGone("HTTP 503"), false);
  assert.equal(linkIsGone("network"), false);
});

test("problems are said in words, unknown ones are kept", () => {
  assert.match(plainProblem("storage-full") ?? "", /no room left/);
  assert.match(plainProblem("debrid-only") ?? "", /only go through your debrid/);
  assert.match(plainProblem("no-debrid") ?? "", /Link a debrid service/);
  assert.match(plainProblem("HTTP 410 Gone") ?? "", /no longer works/);
  assert.equal(plainProblem("something else"), null);
});
