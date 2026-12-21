import { SettingGroup } from "./kit";
import { useSettings } from "@/lib/settings";
import { useEffect, useState } from "react";
import { Info, Link2 } from "./icons";
import { useT } from "@/lib/i18n";
import { ROW_DESC, Section, ToggleRow } from "./shared";
import { useSubTabs } from "./sub-tabs";
import { IdentityTab } from "./account/identity-tab";
import { ProfilesStrip } from "./account/profiles-strip";
import { StartupDefaults } from "./account/startup-defaults";
import { SettingsScopeCard } from "./account/settings-scope-card";
import { StremioCard } from "./account/stremio-card";
import { SyncedAddonsCard } from "./account/synced-addons-card";
import { GitHubAccount } from "@/views/account/github-account";
import { HarborAccountPanel } from "@/views/account/harbor-account-panel";

import { NuvioCard } from "./account/nuvio-card";
import { NuvioSyncedAddonsCard } from "./account/nuvio-synced-addons-card";

import { AccountProviderPanel } from "./account/account-provider-panel";
import { NuvioProfilesTab } from "./account/nuvio-profiles-tab";

import { useProfiles } from "@/lib/profiles";
import { loadNuvioState } from "@/lib/nuvio/nuvio-client";

import { SecondaryPrivilegesCard } from "./account/secondary-privileges-card";
import { ShieldAlert } from "lucide-react";
import { getSecondaryPrivileges } from "@/lib/profiles/privileges";
import { isStremioActivePrimary, activeProfileIsPrimary } from "@/lib/active-profile-id";

type Tab = "profile" | "sync";

export function AccountStub() {
  const t = useT();
  const { profiles, activeProfile, openPicker } = useProfiles();
  const { settings } = useSettings();
  const isNuvio = settings.accountProvider === "nuvio";
  const [nuvioState, setNuvioState] = useState(() => loadNuvioState());
  const [forceTick, setForceTick] = useState(0);
  void forceTick;
  const [tab, setTab] = useState<Tab>("profile");

  useEffect(() => {
    const onSync = () => setNuvioState(loadNuvioState());
    const onProfileSync = () => setForceTick((t) => t + 1);
    const onProviderChanged = () => {
      setTab("sync");
      setForceTick((t) => t + 1);
    };
    window.addEventListener("harbor:account-provider-changed", onProviderChanged);
    window.addEventListener("harbor:nuvio-state-changed", onSync);
    window.addEventListener("harbor:nuvio-profile-changed", onSync);
    window.addEventListener("harbor:nuvio-profiles-updated", onSync);
    window.addEventListener("harbor:active-profile-changed", onProfileSync);
    window.addEventListener("harbor:profiles-updated", onProfileSync);
    window.addEventListener("harbor:secondary-privileges-changed", onProfileSync);
    window.addEventListener("harbor:settings-changed", onProfileSync);
    return () => {
      window.removeEventListener("harbor:account-provider-changed", onProviderChanged);
      window.removeEventListener("harbor:secondary-privileges-changed", onProfileSync);
      window.removeEventListener("harbor:settings-changed", onProfileSync);
      window.removeEventListener("harbor:nuvio-state-changed", onSync);
      window.removeEventListener("harbor:nuvio-profile-changed", onSync);
      window.removeEventListener("harbor:nuvio-profiles-updated", onSync);
      window.removeEventListener("harbor:active-profile-changed", onProfileSync);
      window.removeEventListener("harbor:profiles-updated", onProfileSync);
    };
  }, []);

  const isPrimary =
    activeProfileIsPrimary() ||
    (isNuvio
      ? Number(nuvioState.activeProfileIndex ?? 1) === 1
      : isStremioActivePrimary(activeProfile, profiles));
  // A secondary profile sees only the account parts the primary profile allowed.
  const privs = isPrimary
    ? { canViewHarborAccount: true, canViewAccountProvider: true, canViewProviderAccount: true }
    : getSecondaryPrivileges(settings, isNuvio);
  const restricted =
    !privs.canViewHarborAccount || !privs.canViewAccountProvider || !privs.canViewProviderAccount;

  const tabs = [
    { id: "profile" as const, label: t("Profile") },
    { id: "sync" as const, label: t("Sync & accounts") },
  ];
  useSubTabs(tabs, tab, (id) => setTab(id === "sync" ? "sync" : "profile"));

  return (
    <div key={tab} className="harbor-cascade flex flex-col gap-10">
      {tab === "profile" && (
        <>
          <IdentityTab />
          <ProfilesTab />
        </>
      )}
      {tab === "sync" && (
        <>
          {privs.canViewProviderAccount && (isNuvio ? <NuvioTab /> : <StremioTab />)}
          {privs.canViewHarborAccount && (
            <>
              <Section title={t("Your Pier account")}>
                <GitHubAccount />
              </Section>
              <HarborAccountPanel />
            </>
          )}
          {privs.canViewAccountProvider && <AccountProviderPanel />}
          {restricted && (
            <div className="flex items-center gap-4 rounded-2xl border border-edge-soft bg-elevated/60 px-5 py-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
                <ShieldAlert size={20} strokeWidth={2.2} />
              </span>
              <p className="min-w-0 flex-1 text-[13.5px] leading-relaxed text-ink-muted">
                {t(
                  "Some account settings are only on the primary profile. The primary profile can allow them in Profiles > Privileges for secondary profiles.",
                )}
              </p>
              <button
                type="button"
                onClick={() => openPicker({ kind: "list" })}
                className="h-9 shrink-0 rounded-full bg-white/[0.08] px-4 text-[13px] font-semibold text-ink transition-colors hover:bg-white/[0.12]"
              >
                {t("Switch profile")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function NuvioTab() {
  const t = useT();
  return (
    <>
      <Section
        title={t("Nuvio account")}
        subtitle={t(
          "Connect your Nuvio account to sync watch progress, profile slots, and addons.",
        )}
      >
        <NuvioCard />
      </Section>
      <Section
        title={t("Synced addons")}
        subtitle={t("Pier pulls addons configured in your Nuvio profile.")}
      >
        <NuvioSyncedAddonsCard />
      </Section>
    </>
  );
}

function ProfilesTab() {
  const t = useT();
  const { settings } = useSettings();
  const { profiles, activeProfile } = useProfiles();
  const isNuvio = settings.accountProvider === "nuvio";
  const isPrimary = isNuvio
    ? Number(loadNuvioState().activeProfileIndex ?? 1) === 1
    : isStremioActivePrimary(activeProfile, profiles);

  if (isNuvio) {
    return <NuvioProfilesTab />;
  }

  const canManageStartup = isPrimary || getSecondaryPrivileges(settings, isNuvio).canManageStartup;

  return (
    <Section
      title={t("Profiles")}
      subtitle={t(
        "Create profiles for the people who use Pier. Each can have its own appearance, settings, and PIN.",
      )}
    >
      <SettingGroup label={t("Everyone on this Pier")}>
        <p className={`max-w-[70ch] ${ROW_DESC}`}>
          {isPrimary
            ? t(
                "Choose a profile to switch. Use the pencil to edit its details and access settings.",
              )
            : t(
                "Choose a profile to switch. You can edit your own profile's details and settings.",
              )}
        </p>
        <ProfilesStrip />
      </SettingGroup>
      {canManageStartup && <StartupDefaults />}
      <SettingsScopeCard />
      {isPrimary && <SecondaryPrivilegesCard />}
    </Section>
  );
}

function StremioTab() {
  const t = useT();
  return (
    <>
      <Section
        title={t("Stremio install links")}
        subtitle={t(
          "Pier catches stremio:// install links so the configure-and-install flow stays inside the app. Every install also syncs to your Stremio account, so the official app remains the canonical home for your library.",
        )}
      >
        <StremioDeeplinkRow />
      </Section>

      <Section
        title={t("Stremio account")}
        subtitle={t("Library, watch progress, and addon collection sync from this account.")}
      >
        <StremioCard />
      </Section>
      <Section
        title={t("Synced addons")}
        subtitle={t(
          "Pier pulls your addon collection from Stremio. Manage individual addons in Streaming sources.",
        )}
      >
        <SyncedAddonsCard />
      </Section>
    </>
  );
}

function StremioDeeplinkRow() {
  const t = useT();
  const { settings, update } = useSettings();
  const on = settings.stremioDeeplinkInstall;
  return (
    <SettingGroup>
      <ToggleRow
        label={t("Catch stremio:// install links inside Pier")}
        sub={t(
          "Pier's in-app installer animates the manifest install and keeps you in context. Anything Pier installs is also synced to your Stremio account, so the official app stays the canonical library. Turn this off and Stremio becomes the only handler for stremio:// links; Pier still installs anything you trigger from inside the app (Configure & install, paste, drag-and-drop).",
        )}
        leading={<Link2 size={18} strokeWidth={2} />}
        value={on}
        onChange={(stremioDeeplinkInstall) => update({ stremioDeeplinkInstall })}
      />
      <div className="flex items-start gap-2.5 rounded-[10px] bg-elevated px-4 py-3">
        <Info size={18} className="mt-[2px] shrink-0 text-ink-subtle" />
        <p className={`max-w-[66ch] ${ROW_DESC}`}>
          {on
            ? t(
                "Heads up: if Stremio is also installed, Windows may ask which app to use the first time a stremio:// link fires. Pick Pier to make it stick.",
              )
            : t(
                "stremio:// links now open in the Stremio app. Pier will only install when you trigger it from inside Pier.",
              )}
        </p>
      </div>
    </SettingGroup>
  );
}
