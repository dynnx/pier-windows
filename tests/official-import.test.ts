import "./_localstorage-stub.ts";
import assert from "node:assert/strict";
import test from "node:test";

type Call = [string, unknown];

/** One run of the app: the page opens, and `act` gets a way to touch the window. */
async function open(
  t: test.TestContext,
  status: { watch: boolean; seen: boolean; notice: null },
  act: (touch: () => void, wait: (ms: number) => void) => void = () => {},
): Promise<boolean | undefined> {
  const calls: Call[] = [];
  const heard = new Map<string, () => void>();
  const scope = globalThis as unknown as Record<string, unknown>;
  scope.addEventListener = (name: string, run: () => void) => void heard.set(name, run);
  scope.removeEventListener = (name: string) => void heard.delete(name);
  class Store {
    put() {}
    add() {}
  }
  scope.IDBObjectStore = Store;
  scope.__TAURI_INTERNALS__ = {
    invoke: async (command: string, args: unknown) => {
      calls.push([command, args]);
      return command === "official_import_status" ? status : null;
    },
  };
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  const { followOfficialImport } = await import("../src/lib/official-import.ts");
  await followOfficialImport();
  act(
    () => heard.get("pointerdown")?.(),
    (ms) => t.mock.timers.tick(ms),
  );
  t.mock.timers.reset();
  const said = calls.filter(([name]) => name === "official_import_report").at(-1);
  return (said?.[1] as { untouched: boolean } | undefined)?.untouched;
}

const first = { watch: true, seen: false, notice: null };
const later = { watch: true, seen: true, notice: null };
const roster = (...names: string[]) =>
  JSON.stringify({ profiles: names.map((name) => ({ id: name, name })), activeId: names[0] });

test("what the app writes while it opens is not the user's", async (t) => {
  localStorage.clear();
  const said = await open(t, first, (touch, wait) => {
    localStorage.setItem("harbor.profiles.v1", roster("Primary"));
    wait(3_000);
    touch();
    localStorage.setItem("harbor.some-cache", "x");
    localStorage.setItem("harbor.onboarding", "done");
    wait(6_000);
  });
  assert.equal(said, true);
  assert.equal(await open(t, later), true);
});

test("a profile made by the user settles the import, also just before closing", async (t) => {
  localStorage.clear();
  const said = await open(t, first, (touch) => {
    touch();
    localStorage.setItem("harbor.profiles.v1", roster("Mine"));
    touch();
  });
  assert.equal(said, false);
});

test("opening another profile is not a change, signing in is", async (t) => {
  localStorage.clear();
  localStorage.setItem("harbor.profiles.v1", roster("A", "B"));
  const said = await open(t, first, (touch, wait) => {
    touch();
    const state = JSON.parse(localStorage.getItem("harbor.profiles.v1")!);
    localStorage.setItem("harbor.profiles.v1", JSON.stringify({ ...state, activeId: "B" }));
    wait(3_000);
  });
  assert.equal(said, true);
  localStorage.setItem("harbor.trakt.session.v1.A", "{}");
  assert.equal(await open(t, later), false);
});

test("a baseline that has gone is never taken for an unchanged app", async (t) => {
  localStorage.clear();
  assert.equal(await open(t, later), false);
});
