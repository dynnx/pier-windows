import { Heart } from "lucide-react";
import { PIER_SPONSOR_SHORT, PIER_SPONSOR_URL } from "@/lib/support-pier";
import { openUrl } from "@/lib/window";
import { useT } from "@/lib/i18n";
import { SettingRow } from "@/views/settings/kit";
import { SButton } from "@/views/settings/ui";

/** Settings > About: one quiet row. Opens the sponsor page in the browser; nothing else asks. */
export function SupportPierCard() {
  const t = useT();
  return (
    <SettingRow
      label={PIER_SPONSOR_SHORT}
      desc={t("Pier is free and made by one person. If you enjoy it, you can support development.")}
      icon={<Heart className="h-[18px] w-[18px]" />}
    >
      <SButton onClick={() => void openUrl(PIER_SPONSOR_URL)}>{t("Support Pier")}</SButton>
    </SettingRow>
  );
}
