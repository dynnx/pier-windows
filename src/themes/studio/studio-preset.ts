// Studio: Harbor's default look. A near black canvas, one floating menu down the left, white
// primary actions and quiet grey everything else. The stylesheet is imported here so it is
// always present: the parts that change chrome are gated behind `[data-theme-layout="studio"]`,
// and the `--studio-*` tokens on :root are safe for any theme to read.
import "./studio.css";
import "./studio-top.css";
import "./studio-type.css";
import "./polish.css";
import "./kit.css";
import { t } from "@/lib/i18n";
import type { ThemePreset, ThemePresetId } from "@/lib/theme";

export const STUDIO_PRESET: ThemePreset = {
  id: "studio" as ThemePresetId,
  // Settings print `preset.name` and `preset.blurb` verbatim, so answer them at read time.
  get name() {
    return t("Studio");
  },
  get blurb() {
    return t("Near black and quiet. Pier's default look.");
  },
  swatch: ["#16171a", "#26282d", "#f5f6f8"],
  tokens: {
    "--color-canvas": "#16171a",
    "--color-surface": "#1d1f23",
    "--color-elevated": "#26282d",
    "--color-raised": "#313339",
    "--color-ink": "#f5f6f8",
    "--color-ink-muted": "#abafb9",
    "--color-ink-subtle": "#9094a0",
    "--color-edge": "rgba(255, 255, 255, 0.1)",
    "--color-edge-soft": "rgba(255, 255, 255, 0.06)",
    "--color-accent": "#ffffff",
    "--color-accent-soft": "rgba(255, 255, 255, 0.14)",
    "--color-danger": "#e5484d",
  },
  layout: "studio",
  cardStyle: "flat",
  buttonStyle: "flat",
};
