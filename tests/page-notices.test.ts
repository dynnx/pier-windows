import assert from "node:assert/strict";
import test from "node:test";
import { dropPageNotice, pageNotices, showPageNotice, subscribePageNotices } from "@/lib/page-notices";

test("alerts stack up to four, can be closed, and tell the page", () => {
  let told = 0;
  const stop = subscribePageNotices(() => (told += 1));
  for (let n = 1; n <= 6; n += 1) showPageNotice({ title: `Game ${n}`, body: "" });
  assert.deepEqual(pageNotices().map((one) => one.title), ["Game 3", "Game 4", "Game 5", "Game 6"]);
  const before = told;
  dropPageNotice("nothing");
  assert.equal(told, before);
  dropPageNotice(pageNotices()[0].id);
  assert.equal(pageNotices().length, 3);
  stop();
  showPageNotice({ title: "late", body: "" });
  assert.equal(told, before + 1);
});
