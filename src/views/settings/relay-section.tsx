import { useIsStudio } from "@/chrome/studio/use-studio";
import { TogetherDeployModal } from "@/components/together-deploy-modal";
import { useT } from "@/lib/i18n";
import { RelayDocs } from "./relay-docs";
import { TogetherRelayPanel } from "./relay-panel";
import { Section } from "./shared";

export type RelayMode = "panel" | "docs" | "deploy";

export function RelaySection({
  mode,
  onModeChange,
}: {
  mode: RelayMode;
  onModeChange: (mode: RelayMode) => void;
}) {
  const t = useT();
  // Studio already shows this name and line at the top of the page.
  const studio = useIsStudio();
  if (mode === "panel") {
    return (
      <div
        key="relay-panel"
        className="animate-in fade-in slide-in-from-left-3 rtl:slide-in-from-right-3 duration-300 ease-[cubic-bezier(0.32,0.72,0.24,1)]"
      >
        <Section
          title={t("Pier Relay")}
          bare={studio}
          subtitle={t(
            "A relay is optional: Watch Together works without one. Listen together needs one, and uses the public one if you have none.",
          )}
        >
          <TogetherRelayPanel
            onOpenDocs={() => onModeChange("docs")}
            onOpenDeploy={() => onModeChange("deploy")}
          />
        </Section>
      </div>
    );
  }
  if (mode === "docs") {
    return (
      <div
        key="relay-docs"
        className="animate-in fade-in slide-in-from-right-3 rtl:slide-in-from-left-3 duration-300 ease-[cubic-bezier(0.32,0.72,0.24,1)]"
      >
        <RelayDocs onBack={() => onModeChange("panel")} />
      </div>
    );
  }
  return (
    <div
      key="relay-deploy"
      className="animate-in fade-in slide-in-from-right-3 rtl:slide-in-from-left-3 duration-300 ease-[cubic-bezier(0.32,0.72,0.24,1)]"
    >
      <TogetherDeployModal inline onClose={() => onModeChange("panel")} />
    </div>
  );
}
