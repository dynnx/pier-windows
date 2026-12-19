import assert from "node:assert/strict";
import test from "node:test";
import {
  isLikelyGamepad,
  startWebGamepadSource,
  type GamepadShape,
} from "../src/lib/gamepad/web-source.ts";

function pad(id: string, mapping: string, buttons: number, axes: number): GamepadShape {
  return {
    id,
    mapping,
    buttons: Array.from({ length: buttons }, () => ({ pressed: false, touched: false, value: 0 })),
    axes: Array.from({ length: axes }, () => 0),
  };
}

test("admits pads Chromium reports with the standard mapping", () => {
  const xbox = pad(
    "Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)",
    "standard",
    17,
    4,
  );
  assert.equal(isLikelyGamepad(xbox), true);
});

test("admits DirectInput pads that report no mapping but a gamepad shape", () => {
  const ds4 = pad("Wireless Controller (Vendor: 054c Product: 09cc)", "", 14, 4);
  assert.equal(isLikelyGamepad(ds4), true);

  const stick = pad("Arcade Stick (Vendor: 0f0d Product: 0088)", "", 12, 2);
  assert.equal(isLikelyGamepad(stick), true);
});

test("rejects audio devices Chromium enumerates as gamepads", () => {
  for (const id of [
    "HyperX Cloud III Wireless (Vendor: 03f0 Product: 0d93)",
    "Corsair HS80 Headset (Vendor: 1b1c Product: 0a6b)",
    "USB Audio Device (Vendor: 0d8c Product: 0014)",
    "Headphone Controls (Vendor: 1038 Product: 12ad)",
    "Unknown device (Vendor: 0951 Product: 16a4)",
  ]) {
    assert.equal(isLikelyGamepad(pad(id, "", 12, 4)), false, id);
  }
});

test("rejects HID blobs without a gamepad button and axis shape", () => {
  assert.equal(isLikelyGamepad(pad("Generic HID (Vendor: 1234 Product: 5678)", "", 2, 0)), false);
  assert.equal(isLikelyGamepad(pad("Foot Pedal (Vendor: 05f3 Product: 00ff)", "", 3, 1)), false);
});

test("the device denylist outranks the button and axis shape fallback", () => {
  assert.equal(isLikelyGamepad(pad("HyperX Cloud III Wireless", "", 16, 4)), false);
});

test("on Windows a DualSense comes through the page and an Xbox pad does not", () => {
  const press = { pressed: true, touched: true, value: 1 };
  const dualSense = {
    ...pad(
      "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)",
      "standard",
      18,
      4,
    ),
    index: 1,
    connected: true,
  };
  dualSense.buttons = [press, ...dualSense.buttons.slice(1)];
  const xbox = {
    ...pad("Xbox 360 Controller (XInput STANDARD GAMEPAD)", "standard", 17, 4),
    index: 0,
    connected: true,
    buttons: [press],
  };
  let frame: (() => void) | null = null;
  const fakes: Record<string, unknown> = {
    navigator: { userAgent: "Mozilla/5.0 (Windows NT 10.0)", getGamepads: () => [xbox, dualSense] },
    window: { addEventListener() {}, removeEventListener() {} },
    requestAnimationFrame: (run: () => void) => ((frame = run), 1),
    cancelAnimationFrame() {},
  };
  const before = Object.keys(fakes).map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const,
  );
  for (const [key, value] of Object.entries(fakes))
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  try {
    const pressed: string[] = [];
    let names: string[] = [];
    let allowed = false;
    const stop = startWebGamepadSource({
      onButton: (button, down) => down && pressed.push(button),
      onAxis() {},
      onPads: (pads) => (names = pads.map((p) => p.name)),
      inputAllowed: () => allowed,
    });
    const tick = () => frame?.();
    tick();
    assert.deepEqual(names, [dualSense.id]);
    assert.deepEqual(pressed, [], "held back while another window is in front");
    allowed = true;
    dualSense.buttons[0] = { pressed: false, touched: false, value: 0 };
    tick();
    dualSense.buttons[0] = press;
    tick();
    assert.deepEqual(pressed, ["south"]);
    stop();
  } finally {
    for (const [key, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete (globalThis as Record<string, unknown>)[key];
    }
  }
});
