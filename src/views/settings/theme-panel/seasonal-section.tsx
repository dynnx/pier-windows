import type { ReactNode } from "react";
import { Dropdown } from "@/components/dropdown";
import { isChristmasSeason } from "@/lib/christmas-season";
import { isFestiveSeason } from "@/lib/festive";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import type { Settings } from "@/lib/settings/types";
import { isSpooktoberSeason } from "@/lib/spooktober-season";
import { Moon, Snowflake } from "../icons";
import { SettingGroup, SettingRow } from "../kit";
import { Section, ToggleRow } from "../shared";

type SeasonalBanner = NonNullable<Settings["spooktoberBanner"]>;

function SeasonalBannerRow({
  label,
  desc,
  icon,
  value,
  onChange,
}: {
  label: string;
  desc: string;
  icon: ReactNode;
  value: SeasonalBanner | undefined;
  onChange: (value: SeasonalBanner) => void;
}) {
  const t = useT();
  return (
    <SettingRow label={label} desc={desc} icon={icon}>
      <Dropdown
        value={value ?? "small"}
        options={[
          { value: "disabled", label: t("Disabled") },
          { value: "small", label: t("seasonal.settings.small") },
          { value: "below-hero", label: t("seasonal.settings.belowHero") },
        ]}
        onChange={(next) => onChange(next as SeasonalBanner)}
      />
    </SettingRow>
  );
}

/** The seasonal look is always here to pick; banners and the countdown only show in their season. */
export function SeasonalEventsSection() {
  const t = useT();
  const { settings, update } = useSettings();
  const spooktoberSeason = isSpooktoberSeason();
  const christmasSeason = isChristmasSeason();
  const festiveSeason = isFestiveSeason();
  return (
    <Section title={t("Seasonal events")} subtitle={t("seasonal.settings.subtitle")}>
      <SettingGroup>
        <SettingRow
          label={t("Seasonal look")}
          desc={t("Moves behind the page, never over a video or a book.")}
        >
          <Dropdown
            value={settings.festiveSnow ? settings.seasonPick : "off"}
            options={[
              { value: "auto", label: t("Follow the calendar") },
              { value: "winter", label: t("Winter") },
              { value: "halloween", label: t("Halloween") },
              { value: "summer", label: t("Summer") },
              { value: "off", label: t("Off") },
            ]}
            onChange={(next) =>
              update(
                next === "off"
                  ? { festiveSnow: false }
                  : { festiveSnow: true, seasonPick: next as Settings["seasonPick"] },
              )
            }
          />
        </SettingRow>
        {spooktoberSeason && (
          <SeasonalBannerRow
            label={t("Spooktober banner")}
            desc={t("seasonal.settings.bannerDescription")}
            icon={<Moon size={18} />}
            value={settings.spooktoberBanner}
            onChange={(spooktoberBanner) => update({ spooktoberBanner })}
          />
        )}
        {christmasSeason && (
          <SeasonalBannerRow
            label={t("christmas.settings.banner")}
            desc={t("christmas.settings.bannerDescription")}
            icon={<Snowflake size={18} />}
            value={settings.christmasBanner}
            onChange={(christmasBanner) => update({ christmasBanner })}
          />
        )}
        {festiveSeason && (
          <>
            <ToggleRow
              label={t("Days until Christmas")}
              sub={t("A countdown on Home.")}
              value={settings.festiveCountdown}
              onChange={(festiveCountdown) => update({ festiveCountdown })}
            />
            <ToggleRow
              label={t("Christmas colors")}
              sub={t("Pine green, gold and cranberry. Your own theme comes back on 7 January.")}
              value={settings.festivePalette}
              onChange={(festivePalette) => update({ festivePalette })}
            />
          </>
        )}
      </SettingGroup>
    </Section>
  );
}
