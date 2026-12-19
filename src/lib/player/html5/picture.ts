// The picture dials and the picture shapes for a normal <video>. Brightness, contrast and saturation
// are CSS filters. Gamma and sharpness need a small SVG filter, which Safari doesn't draw on a video.
export type Picture = {
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
  sharpen: number;
};

export const PLAIN: Picture = { brightness: 0, contrast: 0, saturation: 0, gamma: 0, sharpen: 0 };

const FILTER_ID = "harbor-video-picture";
const SVG = "http://www.w3.org/2000/svg";

const within = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const round = (value: number) => Number(value.toFixed(4));

export function isPictureDial(name: string): name is keyof Picture {
  return name in PLAIN;
}

/** The scales are mpv's, so a number means about the same in the app and in a browser. */
export function pictureFilter(picture: Picture, svg: boolean): string {
  const times = (value: number) => round(1 + within(value, -100, 100) / 100);
  const parts: string[] = [];
  if (picture.brightness) parts.push(`brightness(${times(picture.brightness)})`);
  if (picture.contrast) parts.push(`contrast(${times(picture.contrast)})`);
  if (picture.saturation) parts.push(`saturate(${times(picture.saturation)})`);
  if (svg && (picture.gamma || picture.sharpen)) parts.push(`url(#${FILTER_ID})`);
  return parts.join(" ");
}

export function gammaExponent(gamma: number): number {
  return round(8 ** (-within(gamma, -100, 100) / 100));
}

/** A 3 by 3 sharpening kernel that leaves even areas alone. Pier's dial goes from 0 to 2. */
export function sharpenKernel(amount: number): string {
  const side = within(amount, 0, 2) / 4;
  return [0, -side, 0, -side, 1 + side * 4, -side, 0, -side, 0].map(round).join(" ");
}

/** Safari skips an SVG filter on a video, so the two dials that need one are left out there. */
export function svgFiltersWork(agent = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  return /Chrome|Chromium|Firefox/.test(agent);
}

/** Puts the SVG half of the filter into the page the video is on, which can be a small window of its own. */
export function placeSvgFilter(page: Document, picture: Picture): void {
  const old = page.getElementById(FILTER_ID);
  if (!svgFiltersWork() || (!picture.gamma && !picture.sharpen)) {
    old?.closest("svg")?.remove();
    return;
  }
  const make = (name: string, attributes: Record<string, string>, parent: Element) => {
    const made = page.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) made.setAttribute(key, value);
    parent.append(made);
    return made;
  };
  old?.closest("svg")?.remove();
  const root = page.createElementNS(SVG, "svg");
  root.setAttribute("width", "0");
  root.setAttribute("height", "0");
  root.setAttribute("aria-hidden", "true");
  root.style.position = "absolute";
  const filter = make(
    "filter",
    { id: FILTER_ID, "color-interpolation-filters": "sRGB", x: "0", y: "0", width: "1", height: "1" },
    root,
  );
  if (picture.sharpen)
    make(
      "feConvolveMatrix",
      { order: "3", kernelMatrix: sharpenKernel(picture.sharpen), edgeMode: "duplicate", preserveAlpha: "true" },
      filter,
    );
  if (picture.gamma) {
    const transfer = make("feComponentTransfer", {}, filter);
    for (const channel of ["R", "G", "B"])
      make(
        `feFunc${channel}`,
        { type: "gamma", amplitude: "1", exponent: String(gammaExponent(picture.gamma)), offset: "0" },
        transfer,
      );
  }
  page.body.append(root);
}

/** "16:9" or "2.39:1" as a number. Anything else is the video's own shape. */
export function ratioOf(text: string): number | null {
  const [wide, high] = text.split(":").map(Number);
  return wide > 0 && high > 0 ? wide / high : null;
}

/**
 * The browser draws the video as large as fits, in its own shape. This is what is left to do for
 * another shape or a closer view. `zoom` is mpv's: a power of two.
 */
export function shapeTransform(
  box: { width: number; height: number },
  video: { width: number; height: number },
  ratio: number | null,
  zoom: number,
): string {
  let x = 2 ** zoom;
  let y = x;
  if (ratio && box.width > 0 && box.height > 0 && video.width > 0 && video.height > 0) {
    const fitted = (shape: number) => {
      const width = Math.min(box.width, box.height * shape);
      return { width, height: width / shape };
    };
    const now = fitted(video.width / video.height);
    const wanted = fitted(ratio);
    x *= wanted.width / now.width;
    y *= wanted.height / now.height;
  }
  return Math.abs(x - 1) < 0.001 && Math.abs(y - 1) < 0.001 ? "" : `scale(${round(x)}, ${round(y)})`;
}
