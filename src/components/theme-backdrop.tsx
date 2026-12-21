import { AuroraBokeh } from "@/components/aurora-bokeh";
import { LivingColor } from "@/components/living-color";
import { installPosterOpen } from "@/components/studio/poster-open";
import { useLocalDay } from "@/hooks/use-local-day";
import { useEffect } from "react";
import { SEASON_COLORS, shownSeason } from "@/lib/season";
import { useSettings } from "@/lib/settings";
import { activePreset, isLightColor, resolveTokens } from "@/lib/theme";
import { useThemePreview } from "@/lib/theme-preview";
import { useView } from "@/lib/view";

export function ThemeBackdrop() {
  const { settings } = useSettings();
  const { player, view } = useView();
  const preview = useThemePreview();

  const preset = activePreset(settings.theme);
  const wantsBokeh = (preview ? preview.bokeh : !!preset?.bokeh) && view !== "addons";
  const img = settings.theme.backgroundImage ?? preset?.background?.image ?? null;

  // Only the Studio look takes part: the other looks keep the background they came with.
  const living =
    settings.livingColor &&
    !img &&
    !preview &&
    preset?.id === "studio" &&
    !isLightColor(resolveTokens(settings.theme)["--color-canvas"]);
  const season = shownSeason(settings, useLocalDay(living));
  const painted = !!img || living;

  useEffect(installPosterOpen, []);

  // The image is painted at a negative z-index, under the opaque body/#root
  // canvas macOS needs; drop that paint while the image is up.
  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute("data-harbor-backdrop", painted && !player);
    root.toggleAttribute("data-living-color", living && !player);
    return () => {
      root.removeAttribute("data-harbor-backdrop");
      root.removeAttribute("data-living-color");
    };
  }, [painted, living, player]);

  if (player) return null;

  const dim = Math.max(
    0,
    Math.min(1, settings.theme.backgroundDim ?? preset?.background?.dim ?? 0.65),
  );

  if (living) return <LivingColor season={season ? SEASON_COLORS[season] : undefined} />;
  if (!img) {
    return (
      <>
        <div className="pointer-events-none fixed inset-0 -z-30 bg-canvas" />
        {wantsBokeh && <AuroraBokeh />}
      </>
    );
  }
  const isGradient =
    img.startsWith("linear-gradient") ||
    img.startsWith("radial-gradient") ||
    img.startsWith("conic-gradient");
  const presetGradient =
    !!preset?.background?.image && preset.background.image === img && isGradient;
  return (
    <>
      <div
        className="pointer-events-none fixed inset-0 -z-30 bg-cover bg-center"
        style={isGradient ? { background: img } : { backgroundImage: `url(${img})` }}
      />
      {!presetGradient && (
        <div
          className="pointer-events-none fixed inset-0 -z-20"
          style={{ background: "black", opacity: 0.45 }}
        />
      )}
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-canvas"
        style={{ opacity: presetGradient ? 0 : dim }}
      />
      {wantsBokeh && <AuroraBokeh />}
    </>
  );
}
