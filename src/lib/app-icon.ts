import { isTauri } from "@tauri-apps/api/core";
import { osClass } from "@/lib/platform";

function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  try {
    const bin = atob(dataUrl.slice(comma + 1));
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
    return arr;
  } catch {
    return null;
  }
}

/** Windows can't draw an SVG by itself, so the web view does. */
async function svgToPng(dataUrl: string): Promise<string> {
  const picture = new Image();
  picture.src = dataUrl;
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  // An SVG with no size of its own counts as a square.
  const width = picture.naturalWidth || 256;
  const height = picture.naturalHeight || 256;
  const scale = 256 / Math.max(width, height);
  const [w, h] = [width * scale, height * scale];
  canvas.getContext("2d")?.drawImage(picture, (256 - w) / 2, (256 - h) / 2, w, h);
  return canvas.toDataURL("image/png");
}

export type ApplyIconResult = { ok: true } | { ok: false; reason: string };

export async function applyAppIcon(dataUrl: string): Promise<ApplyIconResult> {
  if (!isTauri()) return { ok: false, reason: "not running in the desktop app" };
  if (osClass() === "android" || osClass() === "web") {
    return { ok: false, reason: "app icons are only supported on desktop" };
  }
  if (osClass() === "windows" && dataUrl.startsWith("data:image/svg")) {
    dataUrl = await svgToPng(dataUrl).catch(() => dataUrl);
  }
  const bytes = dataUrl ? dataUrlToBytes(dataUrl) : null;
  if (dataUrl && !bytes) return { ok: false, reason: "could not read the icon image" };
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("set_app_icon", { imageBytes: bytes ? Array.from(bytes) : null });
    return { ok: true };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.error("[harbor] app icon set_app_icon failed:", reason);
    return { ok: false, reason };
  }
}
