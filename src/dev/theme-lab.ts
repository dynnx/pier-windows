// Theme Lab: a dev-only panel for trying canvas colours over the live app. Loaded by main.tsx only
// in `vite dev` with `?lab` in the address. It overrides the theme tokens with an !important
// stylesheet, so the active preset (inline tokens on <html>) is left untouched; "Off" removes it.

type Tokens = Record<string, string>;
type Palette = { id: string; name: string; group: "Dark" | "Light"; base: Tokens };

const STORE = "pier.themeLab";

// The editable core. Everything else (night shades, hover, tooltip) is derived in `expand`.
const CORE = [
  ["--color-canvas", "Canvas"],
  ["--color-surface", "Surface"],
  ["--color-elevated", "Elevated"],
  ["--color-raised", "Raised"],
  ["--color-ink", "Text"],
  ["--color-ink-muted", "Text muted"],
  ["--color-ink-subtle", "Text subtle"],
  ["--color-accent", "Accent"],
] as const;

const dark = (c: string, s: string, e: string, r: string, ink: string, m: string, sub: string) => ({
  "--color-canvas": c,
  "--color-surface": s,
  "--color-elevated": e,
  "--color-raised": r,
  "--color-ink": ink,
  "--color-ink-muted": m,
  "--color-ink-subtle": sub,
  "--color-accent": ink,
});

const PALETTES: Palette[] = [
  {
    id: "graphite",
    name: "Graphite",
    group: "Dark",
    base: dark("#16171a", "#1d1f23", "#26282d", "#313339", "#f5f6f8", "#abafb9", "#9094a0"),
  },
  {
    id: "carbon",
    name: "Carbon",
    group: "Dark",
    base: dark("#121314", "#191a1c", "#222326", "#2c2d31", "#f4f4f5", "#acaeb4", "#8c8f96"),
  },
  {
    id: "slate",
    name: "Slate",
    group: "Dark",
    base: dark("#111520", "#171c28", "#1f2533", "#29303f", "#eef1f7", "#a9b1c2", "#8a93a6"),
  },
  {
    id: "midnight",
    name: "Midnight blue",
    group: "Dark",
    base: dark("#0b1120", "#111a2e", "#18233b", "#212e4a", "#eaf0fb", "#a3b0c9", "#8291ad"),
  },
  {
    id: "espresso",
    name: "Espresso",
    group: "Dark",
    base: dark("#171412", "#1e1a17", "#27221e", "#322c27", "#f6f1ec", "#b8ada3", "#978c82"),
  },
  {
    id: "forest",
    name: "Deep forest",
    group: "Dark",
    base: dark("#0f1513", "#151d1a", "#1c2622", "#25312c", "#eef5f1", "#a6b8af", "#86998f"),
  },
  {
    id: "plum",
    name: "Plum",
    group: "Dark",
    base: dark("#15111a", "#1c1722", "#251e2d", "#2f2739", "#f5f0fa", "#b4a9c2", "#9488a3"),
  },
  {
    id: "dim",
    name: "Dim grey",
    group: "Dark",
    base: dark("#202124", "#28292d", "#303136", "#3a3b41", "#f1f3f4", "#b6b9be", "#969aa0"),
  },
  {
    id: "oled",
    name: "OLED black",
    group: "Dark",
    base: dark("#000000", "#0a0a0b", "#151517", "#202023", "#f5f5f7", "#a8a8ae", "#88888e"),
  },
  {
    id: "white",
    name: "White",
    group: "Light",
    base: {
      ...dark("#ffffff", "#f6f7f8", "#eef0f2", "#e4e7ea", "#111316", "#555a63", "#767b85"),
      "--color-accent": "#111316",
    },
  },
  {
    id: "paper",
    name: "Paper",
    group: "Light",
    base: {
      ...dark("#f7f5f1", "#efece6", "#e7e3db", "#dcd7cd", "#1d1a16", "#5e5850", "#7d766c"),
      "--color-accent": "#1d1a16",
    },
  },
  {
    id: "cloud",
    name: "Cloud",
    group: "Light",
    base: {
      ...dark("#f2f4f7", "#e9edf2", "#dfe4eb", "#d3d9e2", "#121722", "#525b6b", "#727b8b"),
      "--color-accent": "#2563eb",
    },
  },
  {
    id: "mist",
    name: "Mist grey",
    group: "Light",
    base: {
      ...dark("#e8e9ec", "#dfe1e5", "#d5d8dd", "#c9cdd3", "#15171a", "#4f535b", "#6c717a"),
      "--color-accent": "#15171a",
    },
  },
];

const isLight = (hex: string) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const lum = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  return lum > 140;
};

function expand(t: Tokens): Tokens {
  const light = isLight(t["--color-canvas"]);
  const ink = t["--color-ink"];
  return {
    ...t,
    "--color-edge": `color-mix(in srgb, ${ink} ${light ? 14 : 10}%, transparent)`,
    "--color-edge-soft": `color-mix(in srgb, ${ink} ${light ? 8 : 6}%, transparent)`,
    "--color-accent-soft": `color-mix(in srgb, ${t["--color-accent"]} 14%, transparent)`,
    "--studio-night": t["--color-canvas"],
    "--studio-night-surface": t["--color-surface"],
    "--studio-night-card": t["--color-elevated"],
    "--studio-night-raised": t["--color-raised"],
    "--studio-hover": `color-mix(in srgb, ${ink} 6%, transparent)`,
    "--studio-press": `color-mix(in srgb, ${ink} 10%, transparent)`,
    "--studio-active": `color-mix(in srgb, ${ink} ${light ? 8 : 12}%, ${t["--color-canvas"]})`,
    "--studio-primary-bg": ink,
    "--studio-primary-ink": t["--color-canvas"],
    "--studio-panel-bg": `color-mix(in srgb, ${t["--color-elevated"]} 72%, transparent)`,
    "--studio-tooltip-bg": light ? "#16181c" : "#f5f5f5",
    "--studio-tooltip-ink": light ? "#f5f5f5" : "#0f0f0f",
    "--studio-scrim": light ? "rgba(20, 22, 26, 0.32)" : "rgba(0, 0, 0, 0.55)",
  };
}

type State = { on: boolean; id: string; edits: Record<string, Tokens>; open: boolean };

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? "");
    if (s && typeof s.id === "string") return { open: true, edits: {}, ...s };
  } catch {}
  return { on: false, id: "graphite", edits: {}, open: true };
}

export function mountThemeLab() {
  if (document.getElementById("theme-lab")) return;
  let state = load();
  const save = () => localStorage.setItem(STORE, JSON.stringify(state));
  const palette = () => PALETTES.find((p) => p.id === state.id) ?? PALETTES[0];
  const tokens = () => ({ ...palette().base, ...state.edits[state.id] });

  const override = document.createElement("style");
  override.id = "theme-lab-override";
  document.head.append(override);

  const apply = () => {
    if (!state.on) {
      override.textContent = "";
      delete document.documentElement.dataset.themeLab;
      return;
    }
    const all = expand(tokens());
    const light = isLight(all["--color-canvas"]);
    const body = Object.entries(all)
      .map(([k, v]) => `  ${k}: ${v} !important;`)
      .join("\n");
    document.documentElement.dataset.themeLab = light ? "light" : "dark";
    override.textContent = `:root, :root[data-theme-preset] {\n${body}\n  color-scheme: ${light ? "light" : "dark"} !important;\n}\nhtml, body { background: ${all["--color-canvas"]} !important; }\n${light ? LIGHT_FIXES : ""}`;
  };

  const host = document.createElement("div");
  host.id = "theme-lab";
  const shadow = host.attachShadow({ mode: "open" });
  document.body.append(host);

  const render = () => {
    const t = tokens();
    const swatch = (p: Palette) => {
      const b = { ...p.base, ...state.edits[p.id] };
      const sel = state.on && p.id === state.id;
      return `<button class="pal${sel ? " sel" : ""}" data-id="${p.id}" title="${p.name}">
        <span class="chip" style="background:${b["--color-canvas"]}">
          <i style="background:${b["--color-elevated"]}"></i><i style="background:${b["--color-ink"]}"></i>
        </span><span class="nm">${p.name}${state.edits[p.id] ? " •" : ""}</span></button>`;
    };
    const group = (g: Palette["group"]) =>
      `<h4>${g}</h4><div class="grid">${PALETTES.filter((p) => p.group === g)
        .map(swatch)
        .join("")}</div>`;
    shadow.innerHTML = `<style>${CSS}</style>
      <div class="panel${state.open ? "" : " closed"}">
        <header><b>Theme Lab</b><span class="dev">dev</span>
          <button class="tog" data-act="toggle">${state.open ? "–" : "+"}</button></header>
        <div class="body">
          <button class="pal off${state.on ? "" : " sel"}" data-act="off"><span class="chip" style="background:#16171a"><i style="background:#26282d"></i><i style="background:#f5f6f8"></i></span><span class="nm">Current default (off)</span></button>
          ${group("Dark")}${group("Light")}
          <h4>Tweak “${palette().name}”</h4>
          <div class="edit">${CORE.map(
            ([k, label]) =>
              `<label><input type="color" data-k="${k}" value="${t[k]}"${state.on ? "" : " disabled"}><span>${label}</span><code>${t[k]}</code></label>`,
          ).join("")}</div>
          <div class="row">
            <button data-act="reset">Reset tweaks</button>
            <button data-act="copy">Copy tokens</button>
          </div>
        </div>
      </div>`;
  };

  shadow.addEventListener("click", (ev) => {
    const el = (ev.target as HTMLElement).closest("button");
    if (!el) return;
    const act = el.dataset.act;
    if (el.dataset.id) state = { ...state, on: true, id: el.dataset.id };
    else if (act === "off") state = { ...state, on: false };
    else if (act === "toggle") state = { ...state, open: !state.open };
    else if (act === "reset") {
      const edits = { ...state.edits };
      delete edits[state.id];
      state = { ...state, edits };
    } else if (act === "copy") {
      const text = Object.entries(expand(tokens()))
        .map(([k, v]) => `"${k}": "${v}",`)
        .join("\n");
      void navigator.clipboard.writeText(text);
      el.textContent = "Copied";
      return;
    }
    save();
    apply();
    render();
  });

  shadow.addEventListener("input", (ev) => {
    const input = ev.target as HTMLInputElement;
    const k = input.dataset.k;
    if (!k) return;
    state = {
      ...state,
      edits: { ...state.edits, [state.id]: { ...state.edits[state.id], [k]: input.value } },
    };
    save();
    apply();
    const code = input.parentElement?.querySelector("code");
    if (code) code.textContent = input.value;
  });
  shadow.addEventListener("change", () => render());

  apply();
  render();
}

// Parts of Home and the sidebar are drawn for a dark canvas (fixed black glass, white dots, white
// logos). Under a light palette the hero keeps a dark stage, the way TV apps do, and the rest turns light.
const L = ':root[data-theme-lab="light"]';
const HERO = `${L} section:has(> .studio-hero-stage)`;
const LIGHT_FIXES = `
${L} [data-studio-rail][data-icon-rail],
${L} [data-studio-menu-panel="classic"] > [data-panel-glass] {
  background: var(--color-surface) !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
  box-shadow: inset -1px 0 0 var(--color-edge) !important;
}
${HERO} {
  --color-canvas: #0d0e10 !important;
  --color-ink: #ffffff !important;
  --color-ink-muted: rgb(255 255 255 / 0.78) !important;
  --color-ink-subtle: rgb(255 255 255 / 0.62) !important;
  --color-raised: rgb(255 255 255 / 0.16) !important;
  --studio-primary-bg: #ffffff !important;
  --studio-primary-ink: #111316 !important;
  color-scheme: dark;
  background: #0d0e10;
}
${HERO} > .studio-hero-stage { mask-image: none !important; -webkit-mask-image: none !important; }
${HERO} > .studio-hero-stage .bottom-0.h-2\\/5 {
  background-image: linear-gradient(to top, rgb(0 0 0 / 0.7), rgb(0 0 0 / 0.25) 60%, transparent) !important;
}
${L} .pointer-events-none.absolute.inset-x-0.top-0.z-30.h-24 { display: none !important; }
${L} img.invert.grayscale { filter: grayscale(1) !important; opacity: 0.8; }
${L} .border-white\\/15.bg-black\\/60 {
  background: color-mix(in srgb, var(--color-canvas) 88%, transparent) !important;
  color: var(--color-ink) !important;
  border-color: var(--color-edge) !important;
  box-shadow: 0 2px 10px rgb(0 0 0 / 0.12) !important;
}
`;

const CSS = `
:host { all: initial; }
.panel { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: 300px; max-height: calc(100vh - 32px);
  display: flex; flex-direction: column; background: rgba(24,25,28,.94); color: #eceef1; border: 1px solid rgba(255,255,255,.12);
  border-radius: 14px; box-shadow: 0 20px 50px -12px rgba(0,0,0,.6); backdrop-filter: blur(16px);
  font: 12.5px/1.35 system-ui, -apple-system, sans-serif; overflow: hidden; }
.panel.closed { width: auto; }
.panel.closed .body { display: none; }
header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid rgba(255,255,255,.08); }
header b { font-size: 13px; }
.dev { font-size: 10px; padding: 1px 6px; border-radius: 99px; background: #ff6b57; color: #1a0603; font-weight: 600; }
.tog { margin-left: auto; width: 24px; height: 24px; border-radius: 6px; }
.body { overflow: auto; padding: 10px 12px 12px; }
h4 { margin: 12px 0 6px; font-size: 10.5px; letter-spacing: .06em; text-transform: uppercase; color: #9a9ea8; font-weight: 600; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
button { font: inherit; color: inherit; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.08); border-radius: 8px; cursor: pointer; }
button:hover { background: rgba(255,255,255,.11); }
.pal { display: flex; align-items: center; gap: 8px; padding: 5px; text-align: left; width: 100%; }
.pal.sel { border-color: #7aa7ff; background: rgba(122,167,255,.16); }
.chip { position: relative; flex: none; width: 34px; height: 24px; border-radius: 5px; border: 1px solid rgba(255,255,255,.18); overflow: hidden; }
.chip i:first-child { position: absolute; left: 5px; top: 5px; width: 14px; height: 14px; border-radius: 3px; }
.chip i:last-child { position: absolute; right: 5px; top: 9px; width: 7px; height: 7px; border-radius: 50%; }
.nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.edit { display: grid; gap: 4px; }
.edit label { display: grid; grid-template-columns: 28px 1fr auto; align-items: center; gap: 8px; }
.edit input { width: 28px; height: 22px; padding: 0; border: 1px solid rgba(255,255,255,.18); border-radius: 5px; background: none; cursor: pointer; }
.edit code { font: 11px ui-monospace, monospace; color: #9a9ea8; }
.row { display: flex; gap: 6px; margin-top: 10px; }
.row button { flex: 1; padding: 6px; }
`;
