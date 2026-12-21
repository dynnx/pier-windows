import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { GrayjayEntry } from "@/lib/addon-formats/grayjay/config";
import { isAndroidTv } from "@/lib/platform";
import { useSettings } from "@/lib/settings";
import { readLink, siteFromOffer, type SiteOffer } from "@/lib/video-sites/install";
import { nativeSiteFetch } from "@/lib/video-sites/native-fetch";
import { checkSiteVersions, useInstalledSites, useVideoSites } from "@/lib/video-sites/sites";
import { loadSites, removeSite, saveSite, setSiteOn, type InstalledSite } from "@/lib/video-sites/store";
import { dropWaitingSite, useWaitingSites } from "@/lib/video-sites/waiting";
import { installErrorText } from "@/views/video-sites/copy";
import { BpAddonActions } from "../addons/bp-addon-dialogs";
import { BpCommunityRoom } from "../addons/bp-community";
import { BpAddonRow } from "../addons/bp-addon-row";
import { BpActionRow } from "../bp-action-row";
import { BpConfirm } from "../bp-confirm";
import { useBpT } from "../bp-i18n";
import { BpChip, BpChipRow } from "../bp-library-chips";
import {
  BpField,
  BpPhoneChip,
  BpRoom,
  bpRootElement,
  HEADING,
  NOTE,
  useBpWork,
} from "../extensions/bp-room";
import { BpSettingsForm, type BpFormField } from "../extensions/bp-settings-form";
import { BpOfferPage } from "./bp-site-offer";

/** Adds, updates and removes video sites. Nothing is kept before the person said yes to it. */
export function BpSiteManage({
  onAdded,
  onBack,
  returnKey,
}: {
  onAdded: (siteId: string) => void;
  onBack?: () => void;
  returnKey?: string;
}) {
  const t = useBpT();
  const { settings } = useSettings();
  const installed = useInstalledSites();
  const shown = useVideoSites();
  // PARITY-DRIFT: the Mac lists sites that are turned off (and can turn them on/off), the Google TV app hides them
  const sites = isAndroidTv() ? shown : installed;
  const waiting = useWaitingSites();
  const work = useBpWork((error) => installErrorText(t, error));
  const { busy, run } = work;
  const [link, setLink] = useState("");
  const [list, setList] = useState<{ address: string; entries: GrayjayEntry[] } | null>(null);
  const [offer, setOffer] = useState<{ offer: SiteOffer; returnKey: string } | null>(null);
  const [acting, setActing] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const [removing, setRemoving] = useState<InstalledSite | null>(null);
  const [community, setCommunity] = useState(false);
  const root = bpRootElement();

  useEffect(() => {
    if (settings.pluginsAutoCheck) void checkSiteVersions();
  }, [settings.pluginsAutoCheck]);

  const accept = async (accepted: SiteOffer): Promise<string> => {
    const site = siteFromOffer(accepted, Date.now());
    await saveSite(site);
    dropWaitingSite(accepted.configUrl);
    if (!accepted.replaces) onAdded(site.id);
    return accepted.replaces
      ? t("{name} is up to date.", { name: site.config.name })
      : t("{name} is ready.", { name: site.config.name });
  };

  const look = (address: string, back: string, updating?: InstalledSite) => {
    if (!address.trim()) return;
    void run(updating?.id ?? address, async () => {
      const got = await readLink(address, await loadSites(), nativeSiteFetch);
      if (got.kind === "list") {
        setList(got);
        setLink("");
        return t("Found {count} sites in that list.", { count: got.entries.length });
      }
      const { offer: found } = got;
      const same = found.replaces && found.config.version <= found.replaces.config.version;
      if (updating && same) {
        await saveSite({ ...updating, checkedAt: Date.now(), newVersion: null });
        return t("{name} is up to date.", { name: updating.config.name });
      }
      // An update that asks for nothing new was already agreed to.
      if (updating && !found.newAddresses.length && found.signature === updating.signature)
        return accept(found);
      setOffer({ offer: found, returnKey: back });
      return null;
    });
  };

  const actingOn = sites.find((site) => site.id === acting);
  const edited = sites.find((site) => site.id === changing);
  const inList = list?.entries.filter((e) => !sites.some((s) => s.configUrl === e.configUrl));

  let rows = 0;
  return (
    <>
      <BpRoom
        title={sites.length ? t("Manage video sites") : t("Video sites")}
        note={t(
          "Watch videos from other sites with Grayjay plugins. Pier comes with no sites of its own and can't sign in to them, so only what anyone can see shows up.",
        )}
        status={work.status}
        hidden={!!offer || !!edited || community}
        returnKey={returnKey}
        onBack={onBack}
      >
        <BpField
          index={rows++}
          label={t("Plugin link")}
          value={link}
          placeholder="https://example.com/config.json"
          onChange={setLink}
          onSubmit={() => look(link, "site-add")}
        />
        <div data-bp-rail-row={rows++}>
          <BpChipRow>
            <BpChip
              label={t("Look")}
              disabled={!link.trim()}
              restoreKey="site-add"
              onSelect={() => look(link, "site-add")}
            />
            <BpPhoneChip />
          </BpChipRow>
        </div>
        {waiting.length > 0 && <h2 className={HEADING}>{t("Sent from your phone")}</h2>}
        {waiting.map(({ address, name }) => (
          <BpAddonRow
            index={rows++}
            key={address}
            restoreKey={`site-sent:${address}`}
            id={address}
            name={name}
            logo={null}
            note={address}
            action={busy === address ? t("Working…") : t("Look")}
            onPress={() => look(address, `site-sent:${address}`)}
          />
        ))}
        <BpActionRow
          index={rows++}
          restoreKey="site-community"
          name={t("Community add-ons")}
          note={t("Made by other people, not by Pier.")}
          action={t("Open")}
          onPress={() => setCommunity(true)}
        />
        {inList && (
          <>
            <h2 className={HEADING}>{t("In that list")}</h2>
            {!inList.length && <p className={NOTE}>{t("You already have everything in it.")}</p>}
            {inList.map((entry) => (
              <BpAddonRow
                index={rows++}
                key={entry.configUrl}
                restoreKey={`site-entry:${entry.configUrl}`}
                id={entry.configUrl}
                name={entry.name}
                logo={null}
                note={entry.description || entry.configUrl}
                action={busy === entry.configUrl ? t("Working…") : t("Look")}
                onPress={() => look(entry.configUrl, `site-entry:${entry.configUrl}`)}
              />
            ))}
          </>
        )}
        {sites.length > 0 && <h2 className={HEADING}>{t("Your video sites")}</h2>}
        {sites.map((site) => (
          <BpAddonRow
            index={rows++}
            key={site.id}
            restoreKey={`site:${site.id}`}
            id={site.id}
            name={site.config.name}
            logo={site.config.icon || null}
            note={[
              site.config.author && t("by {name}", { name: site.config.author }),
              t("version {n}", { n: site.config.version }),
              site.off && t("Off"),
              site.newVersion !== null && t("version {n} is ready", { n: site.newVersion }),
            ]
              .filter(Boolean)
              .join(" · ")}
            action={
              busy === site.id
                ? t("Working…")
                : site.newVersion !== null
                  ? t("Update")
                  : t("Manage")
            }
            onPress={() => setActing(site.id)}
          />
        ))}
      </BpRoom>

      {community && (
        <BpCommunityRoom
          place="tv-sites"
          kinds={["sites"]}
          returnKey="site-community"
          onBack={() => setCommunity(false)}
        />
      )}
      {offer && (
        <BpOfferPage
          offer={offer.offer}
          returnKey={offer.returnKey}
          onBack={() => {
            // Said no to: it can be sent again.
            dropWaitingSite(offer.offer.configUrl);
            setOffer(null);
          }}
          onAccept={() => {
            const accepted = offer.offer;
            setOffer(null);
            setLink("");
            void run("accept", () => accept(accepted));
          }}
        />
      )}
      {edited && <SiteSettings key={edited.id} site={edited} onBack={() => setChanging(null)} />}
      {actingOn &&
        root &&
        createPortal(
          <BpAddonActions
            title={actingOn.config.name}
            note={actingOn.config.description || actingOn.configUrl}
            actions={[
              {
                key: "update",
                label: actingOn.newVersion === null ? t("Check for update") : t("Update"),
                run: () => look(actingOn.configUrl, `site:${actingOn.id}`, actingOn),
              },
              ...(actingOn.config.settings.some((s) => s.kind !== "heading")
                ? [
                    {
                      key: "settings",
                      label: t("Settings"),
                      run: () => setChanging(actingOn.id),
                    },
                  ]
                : []),
              ...(isAndroidTv()
                ? []
                : [
                    {
                      key: "power",
                      label: actingOn.off ? t("Turn on") : t("Turn off"),
                      run: () => void setSiteOn(actingOn.id, !!actingOn.off),
                    },
                  ]),
              { key: "remove", label: t("Remove"), run: () => setRemoving(actingOn) },
            ]}
            onClose={() => setActing(null)}
          />,
          root,
        )}
      {removing &&
        root &&
        createPortal(
          <BpConfirm
            title={t("Remove {name}?", { name: removing.config.name })}
            body={t("You can add it again at any time.")}
            cancelLabel={t("Keep it")}
            confirmLabel={t("Remove")}
            onCancel={() => setRemoving(null)}
            onConfirm={() => {
              const site = removing;
              setRemoving(null);
              void run(site.id, async () => {
                await removeSite(site.id);
                return t("{name} was removed.", { name: site.config.name });
              });
            }}
          />,
          root,
        )}
    </>
  );
}

function SiteSettings({ site, onBack }: { site: InstalledSite; onBack: () => void }) {
  const asked = site.config.settings;
  const [fields] = useState<BpFormField[]>(() =>
    asked.map((s, i) => {
      if (s.kind === "heading") return { type: "heading", key: `heading:${i}`, label: s.name };
      const base = { key: s.key, label: s.name, note: s.description };
      if (s.kind === "toggle") return { ...base, type: "toggle", warning: s.warning };
      if (s.kind === "choice")
        return {
          ...base,
          type: "choice",
          options: s.options.map((label, at) => ({ value: String(at), label })),
        };
      return { ...base, type: "text" };
    }),
  );
  const start = Object.fromEntries(
    asked.flatMap((s) => {
      if (s.kind === "heading") return [];
      const value = site.settings[s.key] ?? s.fallback;
      return [[s.key, s.kind === "toggle" ? value === "true" : value]];
    }),
  );
  return (
    <BpSettingsForm
      title={site.config.name}
      fields={fields}
      start={start}
      shown={(key, values) => {
        const needs = asked.find((s) => s.kind !== "heading" && s.key === key);
        return !needs || needs.kind === "heading" || !needs.needs || values[needs.needs] === true;
      }}
      returnKey={`site:${site.id}`}
      onSave={(values) =>
        saveSite({
          ...site,
          settings: Object.fromEntries(
            Object.entries(values).map(([key, value]) => [key, String(value)]),
          ),
        })
      }
      onBack={onBack}
    />
  );
}
