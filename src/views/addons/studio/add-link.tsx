import { useEffect, useRef, useState } from "react";
import { AddonLogo } from "@/components/addon-logo";
import { Button, Dialog } from "@/components/studio";
import type { GrayjayEntry } from "@/lib/addon-formats/grayjay/config";
import { lookUpAddonLink } from "@/lib/addons-store/link-fetch";
import type { LinkFound } from "@/lib/addons-store/link-kind";
import { useT } from "@/lib/i18n";
import { addRepoAnyKind, kindFor, loadPluginKinds, pluginKinds } from "@/lib/plugins";
import { InstallError, readLink, siteFromOffer, type SiteOffer } from "@/lib/video-sites/install";
import { nativeSiteFetch } from "@/lib/video-sites/native-fetch";
import { loadSites, saveSite } from "@/lib/video-sites/store";
import { Spinner, canRunPlugins } from "@/views/plugins/studio/shared";
import { installErrorText } from "@/views/video-sites/copy";
import { OfferModal } from "@/views/video-sites/settings-tab";
import { coversText, familyLabel, linkErrorText } from "./words";

const MAX_NAMES = 6;

/**
 * One field for any link. Harbor works out what it leads to, shows it, and adds it only after a
 * yes. Stremio add-ons and video sites have a question of their own with more to say, so those are
 * handed over instead of being asked about twice.
 */
export function AddLinkDialog({
  initialLink,
  onClose,
  onStremio,
  onAdded,
  onList,
}: {
  /** A link to look at straight away, from a list the page offered. */
  initialLink?: string;
  onClose: () => void;
  onStremio: (url: string) => void;
  onAdded: (text: string, name: string) => void;
  /** A list with more than one add-on in it was added. */
  onList: (repoUrl: string) => void;
}) {
  const t = useT();
  const [link, setLink] = useState(initialLink ?? "");
  const [found, setFound] = useState<LinkFound | null>(null);
  const [sites, setSites] = useState<GrayjayEntry[] | null>(null);
  const [offer, setOffer] = useState<SiteOffer | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    field.current?.focus();
    return () => {
      alive.current = false;
    };
  }, []);

  const work = async (key: string, job: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      await job();
    } catch (problem) {
      if (alive.current)
        setError(
          problem instanceof InstallError
            ? installErrorText(t, problem)
            : linkErrorText(t, problem),
        );
    }
    if (alive.current) setBusy(null);
  };

  const readSite = async (address: string) => {
    const got = await readLink(address, await loadSites(), nativeSiteFetch);
    if (!alive.current) return;
    if (got.kind === "list") setSites(got.entries);
    else setOffer(got.offer);
  };

  const look = (address = link) =>
    work("look", async () => {
      const answer = await lookUpAddonLink(address);
      if (!alive.current) return;
      if (answer.goesTo === "stremio") return onStremio(answer.url);
      if (!canRunPlugins())
        return setError(
          t("{kind} add-ons need the Pier app or Pier Server to run.", {
            kind: familyLabel(t, answer.family),
          }),
        );
      if (answer.goesTo === "site" || answer.goesTo === "site-list") await readSite(answer.url);
      else {
        await loadPluginKinds();
        setFound(answer);
      }
    });

  const add = (answer: LinkFound) =>
    work("add", async () => {
      const held = pluginKinds()
        .flatMap((adapter) => adapter.repos())
        .find((repo) => repo.url === answer.url);
      const repo = held ?? (await addRepoAnyKind(answer.url));
      const only = repo.entries.length === 1 ? repo.entries[0] : null;
      if (!only) return onList(repo.url);
      if (!only.installed) await kindFor(repo.kind).install(repo.url, only.id);
      onAdded(t("Installed"), only.name);
    });

  // A link handed in is read once, as if it had been pasted and Continue pressed.
  const lookedAt = useRef(false);
  useEffect(() => {
    if (!initialLink || lookedAt.current) return;
    lookedAt.current = true;
    void look(initialLink);
  }, [initialLink]);

  if (offer)
    return (
      <OfferModal
        offer={offer}
        onClose={() => (sites ? setOffer(null) : onClose())}
        onAccept={() =>
          void work("site", async () => {
            const site = siteFromOffer(offer, Date.now());
            await saveSite(site);
            onAdded(offer.replaces ? t("Updated") : t("Installed"), site.config.name);
          })
        }
      />
    );

  const problem = error && (
    <p role="alert" className="text-[15px] leading-[22px] text-danger">
      {error}
    </p>
  );
  const back = () => {
    setFound(null);
    setSites(null);
    setError(null);
  };

  if (sites)
    return (
      <Dialog
        onClose={onClose}
        title={t("Pick a video site")}
        footer={
          <Button variant="ghost" onClick={back}>
            {t("Back")}
          </Button>
        }
      >
        <ul className="divide-y divide-edge-soft">
          {sites.map((entry) => (
            <li key={entry.configUrl} className="flex items-center gap-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-ink">
                  {entry.name}
                </span>
                {entry.description && (
                  <span className="block truncate text-[14px] text-ink-muted">
                    {entry.description}
                  </span>
                )}
              </span>
              <Button
                disabled={!!busy}
                icon={busy === entry.configUrl ? <Spinner /> : undefined}
                onClick={() => void work(entry.configUrl, () => readSite(entry.configUrl))}
              >
                {t("Add")}
              </Button>
            </li>
          ))}
        </ul>
        {problem}
      </Dialog>
    );

  if (found)
    return (
      <Dialog
        onClose={onClose}
        title={t("Add {name}?", { name: found.name })}
        footer={
          <>
            <Button variant="ghost" disabled={!!busy} onClick={back}>
              {t("Back")}
            </Button>
            <Button
              variant="primary"
              disabled={!!busy}
              icon={busy ? <Spinner /> : undefined}
              onClick={() => void add(found)}
            >
              {t("Add")}
            </Button>
          </>
        }
      >
        <Review found={found} />
        {problem}
      </Dialog>
    );

  return (
    <Dialog
      onClose={onClose}
      title={t("Add an add-on")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!!busy || !link.trim()}
            icon={busy ? <Spinner /> : undefined}
            onClick={() => void look()}
          >
            {busy ? t("Checking…") : t("Continue")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-2">
          <span className="text-[15px] leading-[22px] text-ink-muted">
            {t("Paste the link of any add-on or list. Pier works out what it is.")}
          </span>
          <input
            ref={field}
            dir="ltr"
            value={link}
            data-tv-text-field=""
            aria-label={t("Link")}
            aria-invalid={!!error}
            onChange={(e) => {
              setLink(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (link.trim()) void look();
            }}
            placeholder="https://example.com/manifest.json"
            inputMode="url"
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            className="h-11 rounded-[var(--studio-radius-md)] border border-edge bg-canvas px-3.5 text-[15px] text-ink outline-none transition-colors placeholder:text-ink-subtle focus:border-ink/40"
          />
        </label>
        {problem}
      </div>
    </Dialog>
  );
}

/** What the link turned out to be, before anything from it runs. */
function Review({ found }: { found: LinkFound }) {
  const t = useT();
  const count = found.entries.length;
  const names = found.entries.slice(0, MAX_NAMES).map((entry) => entry.name);
  const facts: Array<[string, string]> = [
    [t("Type"), familyLabel(t, found.family)],
    [t("What it does"), coversText(t, found.covers)],
    ...(found.author ? ([[t("Made by"), found.author]] as Array<[string, string]>) : []),
    ...(count > 1
      ? ([
          [
            t("Add-ons in it"),
            count > names.length
              ? t("{names} and {count} more", {
                  names: names.join(", "),
                  count: count - names.length,
                })
              : names.join(", "),
          ],
        ] as Array<[string, string]>)
      : []),
  ];
  return (
    <div className="flex flex-col gap-5 pb-1">
      <div className={`flex gap-4 ${found.description ? "items-start" : "items-center"}`}>
        <AddonLogo
          addonId={found.url}
          addonName={found.name}
          manifestLogo={found.icon ?? (count === 1 ? found.entries[0].icon : undefined)}
          size="tile"
        />
        <div className="min-w-0 flex-1">
          {found.description && (
            <p className="line-clamp-3 text-[15px] leading-[22px] text-ink">{found.description}</p>
          )}
          <p dir="ltr" className="break-all text-start text-[13px] leading-5 text-ink-subtle">
            {found.url}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px] leading-[22px]">
        {facts.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-ink-muted">{name}</dt>
            <dd className="min-w-0 text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[15px] leading-[22px] text-ink-muted">
        {t(
          "Pier did not make it and has not checked it. Only go on if you trust the people behind it.",
        )}{" "}
        {count !== 1 && t("You pick what to install from it next.")}
      </p>
    </div>
  );
}
