import { RotateCcw } from "lucide-react";
import { useSettings } from "@/lib/settings";
import { useBpT } from "../bp-i18n";
import { bpNavId } from "../bp-studio-places";
import { BpsButton, BpsSettingsGroup } from "../studio";
import { BpArrangeList } from "./bp-arrange-list";
import { BpHomePane } from "./bp-home-pane";
import { moveBpMenuPage } from "./bp-menu-order";
import { useBpMenuParts } from "./bp-pages";

/** Settings, Appearance, Customize menu: the same saved menu as on the Mac. */
export function BpMenuPane({ onBack }: { onBack: () => void }) {
  const t = useBpT();
  const { settings, update } = useSettings();
  const parts = useBpMenuParts();
  const menu = settings.navCustomization;
  const drawn = parts.map((part) => part.entries.map((entry) => bpNavId(entry.kind)));

  return (
    <BpHomePane
      title={t("Customize menu")}
      subtitle={t("Press a page to show or hide it. Use the arrows to move it.")}
      onBack={onBack}
      actions={
        <BpsButton
          icon={<RotateCcw aria-hidden size={18} strokeWidth={2} />}
          restoreKey="menu:reset"
          onSelect={() => update({ navCustomization: { ...menu, order: [], hidden: [] } })}
        >
          {t("Reset to default")}
        </BpsButton>
      }
    >
      {parts.map((part) => (
        <BpsSettingsGroup key={part.id} title={part.label ? t(part.label) : undefined}>
          <BpArrangeList
            list={`menu-${part.id}`}
            items={part.entries.map((entry) => ({
              key: bpNavId(entry.kind),
              title: t(entry.label),
              value: menu.hidden.includes(bpNavId(entry.kind)) ? t("Hidden") : "",
            }))}
            onPress={(id) =>
              update({
                navCustomization: {
                  ...menu,
                  hidden: menu.hidden.includes(id)
                    ? menu.hidden.filter((each) => each !== id)
                    : [...menu.hidden, id],
                },
              })
            }
            onMove={(id, delta) =>
              update({
                navCustomization: { ...menu, order: moveBpMenuPage(menu.order, drawn, id, delta) },
              })
            }
          />
        </BpsSettingsGroup>
      ))}
    </BpHomePane>
  );
}
