import { GalleryVerticalEnd } from "lucide-react";
import { useEffect } from "react";
import { registerStudioRailAction } from "@/chrome/studio/rail-actions";
import { learningOn } from "@/lib/first-run/learning";
import { useActiveKid } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { openSublingPage } from "@/lib/subling/pages";

/**
 * Subling's Cards on the Studio rail, for anyone learning a language (Subling on in the player).
 * Never for a kid. Mounted once by App for the Studio layout.
 */
export function CardsRailAction() {
  const { settings } = useSettings();
  const kid = !!useActiveKid();
  const on = learningOn(settings, kid);
  useEffect(() => {
    if (!on) return;
    return registerStudioRailAction({
      id: "subling-cards",
      label: "Cards",
      slot: "bottom",
      order: -5,
      icon: (active) => <GalleryVerticalEnd size={20} strokeWidth={active ? 2 : 1.75} />,
      onSelect: () => openSublingPage("cards/cards.html"),
    });
  }, [on]);
  return null;
}
