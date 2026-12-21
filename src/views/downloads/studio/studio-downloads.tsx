import { useRef, useState } from "react";
import { Plus, Search, Settings2 } from "lucide-react";
import { Button, PageHeader, UnderlineTabs, type TabItem } from "@/components/studio";
import { useAutoDownload } from "@/lib/auto-download";
import { useApprovals } from "@/lib/auto-download/approvals";
import { useT } from "@/lib/i18n";
import { useSectionBack } from "@/lib/section-back";
import { useSessionState } from "@/lib/session-state";
import { useScrollMemory } from "@/lib/view";
import { StreamingNowButton } from "../streaming-now";
import { ApprovalsTab } from "./approvals-tab";
import { CloudTab } from "./cloud-tab";
import { ProfileDialog } from "./profile-dialog";
import { ProfilesTab } from "./profiles-tab";
import { ReplacementsTab } from "./replacements-tab";
import { AddTitlesDialog } from "./add-titles-dialog";
import { RuleEditor } from "./rule-editor";
import { RulesTab } from "./rules-tab";
import { SearchReleasesDialog } from "./search-releases-dialog";
import { SettingsTab } from "./settings-tab";
import { TransferDetail } from "./transfer-detail";
import { TransfersTab } from "./transfers-tab";

type Tab = "transfers" | "cloud" | "rules" | "approval" | "replacements" | "profiles" | "settings";

type Page =
  | { kind: "list" }
  | { kind: "transfer"; id: string }
  | { kind: "rule"; id: string | null };

type Overlay = "search" | "add-titles" | "new-profile" | null;

/** Downloads in the Studio look: transfers plus automatic download rules, approvals,
 * replacements and profiles. The classic page stays in `downloads.tsx`. */
export function StudioDownloads({ active }: { active: boolean }) {
  const t = useT();
  const [tab, setTab] = useSessionState<Tab>("downloads.studio.tab", "transfers");
  const [page, setPage] = useState<Page>({ kind: "list" });
  const [overlay, setOverlay] = useState<Overlay>(null);
  const scrollRef = useRef<HTMLElement>(null);
  const rules = useAutoDownload();
  const approvals = useApprovals();
  const waiting = approvals.filter((a) => rules.some((r) => r.id === a.ruleId)).length;

  const backToList = () => setPage({ kind: "list" });
  useSectionBack(backToList, page.kind !== "list");
  useScrollMemory("downloads", scrollRef, active && page.kind === "list");

  const tabs: TabItem<Tab>[] = [
    { id: "transfers", label: t("Transfers") },
    { id: "cloud", label: t("Debrid cloud") },
    { id: "rules", label: t("Rules"), count: rules.length || undefined },
    { id: "approval", label: t("Waiting for approval"), count: waiting || undefined },
    { id: "replacements", label: t("Replacements") },
    { id: "profiles", label: t("Profiles") },
    { id: "settings", label: t("Settings") },
  ];

  const actions =
    tab === "transfers" ? (
      <>
        <StreamingNowButton active={active} />
        <Button
          variant="secondary"
          icon={<Settings2 size={15} aria-hidden />}
          onClick={() => setTab("settings")}
        >
          {t("Download settings")}
        </Button>
        <Button
          variant="primary"
          icon={<Search size={15} aria-hidden />}
          onClick={() => setOverlay("search")}
        >
          {t("Search releases")}
        </Button>
      </>
    ) : tab === "rules" ? (
      <>
        <Button variant="secondary" onClick={() => setOverlay("add-titles")}>
          {t("Add titles")}
        </Button>
        <Button
          variant="primary"
          icon={<Plus size={15} aria-hidden />}
          onClick={() => setPage({ kind: "rule", id: null })}
        >
          {t("New rule")}
        </Button>
      </>
    ) : tab === "profiles" ? (
      <Button
        variant="primary"
        icon={<Plus size={15} aria-hidden />}
        onClick={() => setOverlay("new-profile")}
      >
        {t("New profile")}
      </Button>
    ) : null;

  return (
    <main ref={scrollRef} className="flex-1 overflow-y-auto bg-canvas pb-24">
      {page.kind === "transfer" ? (
        <TransferDetail key={page.id} id={page.id} onBack={backToList} />
      ) : page.kind === "rule" ? (
        <RuleEditor key={page.id ?? "new"} ruleId={page.id} onDone={backToList} />
      ) : (
        <div className="studio-anim-fade-in">
          <PageHeader title={t("Downloads")} actions={actions}>
            <UnderlineTabs
              tabs={tabs}
              value={tab}
              onChange={setTab}
              label={t("Downloads sections")}
            />
          </PageHeader>
          <div key={tab} className="studio-anim-fade-in px-[var(--studio-page-x)] pt-6">
            {tab === "transfers" && (
              <TransfersTab active={active} onOpen={(id) => setPage({ kind: "transfer", id })} />
            )}
            {tab === "cloud" && <CloudTab />}
            {tab === "rules" && (
              <RulesTab
                onEdit={(id) => setPage({ kind: "rule", id })}
                onNew={() => setPage({ kind: "rule", id: null })}
              />
            )}
            {tab === "approval" && <ApprovalsTab />}
            {tab === "replacements" && <ReplacementsTab />}
            {tab === "profiles" && <ProfilesTab onNew={() => setOverlay("new-profile")} />}
            {tab === "settings" && <SettingsTab />}
          </div>
        </div>
      )}
      {overlay === "search" && <SearchReleasesDialog onClose={() => setOverlay(null)} />}
      {overlay === "add-titles" && <AddTitlesDialog onClose={() => setOverlay(null)} />}
      {overlay === "new-profile" && (
        <ProfileDialog profileId={null} onClose={() => setOverlay(null)} />
      )}
    </main>
  );
}
