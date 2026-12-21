/** Harbor's theme under Subling's own colour names, for its pages shown inside Harbor. */
const FROM_HARBOR: Record<string, string> = {
  "--bg": "--color-canvas",
  "--bg2": "--color-surface",
  "--bg3": "--color-elevated",
  "--btn": "--color-elevated",
  "--seg-on": "--color-raised",
  "--sl-nav-bg": "--color-surface",
  "--text": "--color-ink",
  "--text2": "--color-ink-muted",
  "--text3": "--color-ink-subtle",
  "--border": "--color-edge",
  "--sep": "--color-edge-soft",
  "--accent": "--color-accent",
  "--accent-soft": "--color-accent-soft",
};

export type SublingTheme = { mode: "light" | "dark"; css: string };

export function sublingTheme(root: HTMLElement = document.documentElement): SublingTheme {
  const style = getComputedStyle(root);
  const lines: string[] = [];
  for (const [name, token] of Object.entries(FROM_HARBOR)) {
    const value = style.getPropertyValue(token).trim();
    if (value) lines.push(`${name}:${value} !important`);
  }
  // Harbor's accents are light on dark and dark on light: text on one takes the page's colour.
  lines.push(
    "--accent-strong:var(--accent) !important",
    "--accent-text:var(--bg) !important",
    "--link:var(--accent) !important",
  );
  const font = style.getPropertyValue("--font-sans").trim();
  return {
    mode: root.dataset.themeMode === "light" ? "light" : "dark",
    css:
      `:root,:root[data-theme]{${lines.join(";")}}` +
      (font ? `html,body{font-family:${font} !important}` : "") +
      // Harbor shows the sections itself (src/views/subling.tsx).
      ":root{--sl-nav-w:0px !important}nav.sl-nav{display:none !important}" +
      // With Transparency on, Pier's colour shows through the page; cards keep their own fill.
      (root.hasAttribute("data-living-color")
        ? "html,body,.page,.wrap{background:transparent !important}"
        : "") +
      (root.dataset.themeLayout === "studio" ? studioCss(style) : ""),
  };
}

/**
 * Studio's look over Subling's pages: they line up with Pier's header above them instead of
 * floating in a centred column, take Studio's title lettering and rounder cards, and drop the page
 * title that only repeats the tab Pier shows.
 */
function studioCss(style: CSSStyleDeclaration): string {
  const pageX = style.getPropertyValue("--studio-page-x").trim() || "32px";
  const title = style.getPropertyValue("--studio-font-title").trim();
  const titleFont = title ? `font-family:${title} !important;` : "";
  const weight = style.getPropertyValue("--studio-title-weight").trim() || "500";
  return (
    ":root{--r:14px !important;--r-s:9px !important}" +
    `.page,.wrap{margin-inline:0 !important;padding:24px ${pageX} 72px !important}` +
    `h1,h2.title{${titleFont}font-weight:${weight} !important;letter-spacing:-.01em !important}` +
    `:is(.sh,.sc-head,.opts summary) h2{${titleFont}font-size:19px !important;font-weight:${weight} !important;letter-spacing:-.01em !important}` +
    ".pagehead>h1{display:none !important}" +
    ".pagehead:not(:has(>:not(h1,.grow,[hidden]))){display:none !important}" +
    ".card{border-color:rgb(255 255 255/.06) !important;box-shadow:none !important}" +
    ":root[data-theme=light] .card{border-color:rgb(0 0 0/.08) !important}" +
    ".card.empty{border-style:dashed !important;border-color:rgb(255 255 255/.12) !important}" +
    "#greet{font-size:32px !important}" +
    ".side>:is(.side-sec,.rv.optional){padding:16px 18px !important;border:1px solid rgb(255 255 255/.06) !important;border-radius:14px !important;background:var(--bg2) !important}" +
    `.side-sec :is(h2,summary h2){${titleFont}font-size:16px !important;font-weight:${weight} !important}`
  );
}
