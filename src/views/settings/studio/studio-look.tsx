import { ChevronRight } from "../icons";
import { Select } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { getThemeById, type ActiveThemeId } from "@/lib/theme";
import { nextBackgroundImage } from "@/lib/theme-background";
import { STUDIO_PRESET } from "@/themes/studio/studio-preset";
import { STUDIO_VARIANTS } from "@/themes/studio-variants/studio-variants";
import { SSection, SRow } from "../ui";
import { useSettingsActiveContext } from "../shared";

const LOOKS = [STUDIO_PRESET, ...STUDIO_VARIANTS];

function Swatch({ colors }: { colors: readonly string[] }) {
  return (
    <span aria-hidden className="sset-swatch">
      {colors.map((color, i) => (
        <span key={i} style={{ background: color }} />
      ))}
    </span>
  );
}

/**
 * The Studio look's Appearance group: Default and its five variants in one dropdown, a way to
 * every other Harbor theme, and (on General) the Custom CSS box. Choosing a look writes the
 * same `theme.preset` the theme gallery writes, so either place can undo the other.
 */
export function StudioLookSection({ general = false }: { general?: boolean }) {
  const t = useT();
  const { settings, update } = useSettings();
  const { setActive } = useSettingsActiveContext();
  const current = settings.theme.preset;
  const onLook = LOOKS.some((look) => look.id === current);
  const otherName = onLook
    ? null
    : current === "custom"
      ? t("Custom colors")
      : (getThemeById(current)?.name ?? t("Another theme"));

  const options = [
    ...LOOKS.map((look) => ({
      value: look.id,
      label: look.id === STUDIO_PRESET.id ? t("Default") : look.name,
      left: <Swatch colors={look.swatch} />,
    })),
    ...(otherName ? [{ value: current, label: otherName }] : []),
  ];

  const choose = (id: string) => {
    if (id === current) return;
    const previous = current === "custom" ? null : getThemeById(current);
    const next = getThemeById(id);
    if (!next) return;
    update({
      theme: {
        ...settings.theme,
        preset: id as ActiveThemeId,
        backgroundImage: nextBackgroundImage(settings.theme.backgroundImage, previous, next),
      },
    });
  };

  return (
    <SSection label={t("Appearance")}>
      <SRow
        title={t("Theme")}
        description={
          onLook
            ? LOOKS.find((look) => look.id === current)?.blurb
            : t("You are using another Pier theme. Pick a look here to switch back.")
        }
        trailing={<Select label={t("Theme")} value={current} options={options} onChange={choose} />}
      />
      {general && (
        <SRow
          title={t("More themes")}
          description={t("Every Pier theme, your own themes, fonts and the app icon.")}
          onClick={() => setActive("theme")}
          trailing={
            <ChevronRight
              size={20}
              strokeWidth={2.2}
              className="shrink-0 text-ink-subtle rtl:-scale-x-100"
            />
          }
        />
      )}
      {general && (
        <div className="hset-row" data-span="">
          <span className="hset-row-text">
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="hset-row-title">{t("Custom CSS")}</span>
              <span className="hset-row-desc">
                {t(
                  "Live-injected into the document. Use it to retheme buttons, change spacing, recolor anything.",
                )}
              </span>
            </span>
          </span>
          <span className="hset-row-control">
            <textarea
              aria-label={t("Custom CSS")}
              value={settings.customCss ?? ""}
              onChange={(e) => update({ customCss: e.target.value })}
              placeholder="/* .harbor-seek-fill { box-shadow: 0 0 12px var(--color-accent); } */"
              rows={5}
              spellCheck={false}
              className="sset-code"
            />
          </span>
        </div>
      )}
    </SSection>
  );
}
