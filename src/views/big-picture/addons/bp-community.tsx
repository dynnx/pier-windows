import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Languages } from "lucide-react";
import type { CommunityAddon, CommunityKind } from "@/lib/addons-store/community-lists";
import {
  ALL_LANGUAGES,
  MY_LANGUAGES,
  useCommunityBrowser,
} from "@/lib/addons-store/use-community-browser";
import { useSettings } from "@/lib/settings";
import {
  communityAbout,
  communityErrorText,
  communityKindLabel,
  communityNote,
} from "@/views/addons/community/words";
import { BpActionRow } from "../bp-action-row";
import { BpConfirm } from "../bp-confirm";
import { useBpT } from "../bp-i18n";
import { BpChip, BpChipDivider, BpChipRow } from "../bp-library-chips";
import {
  BpField,
  BpPick,
  BpRoom,
  BpRowsLoading,
  bpRootElement,
  focusBpKey,
  NOTE,
} from "../extensions/bp-room";
import { BpOfferPage } from "../sites/bp-site-offer";
import { useBpStudio } from "../studio";
import { BpAddonRow } from "./bp-addon-row";

const STEP = 40;

type Props = {
  /** Keeps what was picked here apart from the other pages. */
  place: string;
  kinds: CommunityKind[];
  /** Where a page is about several kinds, the one it opens on. */
  start?: CommunityKind;
};

/** Add-ons for other apps, from the lists their communities keep. Rows for a page that has its own title. */
export function BpCommunityRows({ place, kinds, start, from }: Props & { from: number }) {
  const t = useBpT();
  const studio = useBpStudio();
  const { settings, update } = useSettings();
  const [text, setText] = useState("");
  const [kind, setKind] = useState<CommunityKind | null>(start ?? null);
  const [limit, setLimit] = useState(STEP);
  const [picking, setPicking] = useState(false);
  const [asking, setAsking] = useState<{ address: string; answer: (yes: boolean) => void } | null>(
    null,
  );
  const ask = useCallback(
    (address: string) => new Promise<boolean>((answer) => setAsking({ address, answer })),
    [],
  );
  const { mangaEnabled } = settings;
  const onAdded = useCallback(
    (addon: CommunityAddon) => {
      // Pier's own search asks manga sources only once this is on.
      if (addon.plugin === "manga" && !mangaEnabled) update({ mangaEnabled: true });
    },
    [mangaEnabled, update],
  );
  const list = useCommunityBrowser({
    t,
    place,
    kinds: kind ? [kind] : kinds,
    text,
    errorText: communityErrorText,
    ask,
    onAdded,
  });
  useEffect(() => setLimit(STEP), [text, kind, list.language]);

  const answer = (yes: boolean) => {
    asking?.answer(yes);
    setAsking(null);
  };
  const languages = [
    { value: MY_LANGUAGES, label: t("My languages") },
    { value: ALL_LANGUAGES, label: t("All languages") },
    ...list.languages,
  ];
  const left = list.rows.length - limit;
  const root = bpRootElement();

  let rows = from;
  return (
    <>
      <p className={NOTE}>{t("Made by other people, not by Pier.")}</p>
      <BpField
        index={rows++}
        label={t("Search community add-ons")}
        value={text}
        placeholder=""
        onChange={setText}
      />
      <div data-bp-rail-row={rows++}>
        <BpChipRow>
          {kinds.length > 1 && (
            <>
              <BpChip
                label={t("All")}
                selected={!kind}
                restoreKey={`community:${place}:all`}
                onSelect={() => setKind(null)}
              />
              {kinds.map((one) => (
                <BpChip
                  key={one}
                  label={communityKindLabel(t, one)}
                  selected={kind === one}
                  restoreKey={`community:${place}:${one}`}
                  onSelect={() => setKind(one)}
                />
              ))}
              <BpChipDivider />
            </>
          )}
          <BpChip
            label={languages.find((one) => one.value === list.language)?.label ?? t("My languages")}
            icon={<Languages size={18} strokeWidth={2.1} />}
            restoreKey={`community:${place}:language`}
            onSelect={() => setPicking(true)}
          />
        </BpChipRow>
      </div>

      {list.rows.slice(0, limit).map((addon) => {
        const added = list.isAdded(addon);
        return (
          <BpAddonRow
            index={rows++}
            key={addon.id}
            restoreKey={`community-row:${addon.id}`}
            id="community"
            name={addon.name}
            logo={addon.icon ?? null}
            note={
              list.errors[addon.id] ??
              [communityNote(t, addon, list.languageName), communityAbout(t, addon)]
                .filter(Boolean)
                .join(" · ")
            }
            action={added ? t("Added") : list.busy === addon.id ? t("Adding…") : t("Add")}
            busy={list.busy !== null || added}
            onPress={() => void list.add(addon)}
          />
        );
      })}
      {left > 0 && (
        <BpActionRow
          index={rows++}
          restoreKey={`community:${place}:more`}
          name={t("Show more")}
          note={t("{count} more", { count: left })}
          action=""
          onPress={() => {
            const next = list.rows[limit];
            setLimit((n) => n + STEP);
            requestAnimationFrame(() => focusBpKey(`community-row:${next.id}`));
          }}
        />
      )}
      {list.loading &&
        (studio ? <BpRowsLoading /> : <p className={NOTE}>{t("Reading the list…")}</p>)}
      {!list.rows.length && !list.loading && !list.failed.length && (
        <p className={NOTE}>{t("No add-ons match")}</p>
      )}
      {list.elsewhere > 0 && left <= 0 && (
        <BpActionRow
          index={rows++}
          restoreKey={`community:${place}:elsewhere`}
          name={t("{count} more in other languages", { count: list.elsewhere })}
          note=""
          action={t("Show")}
          onPress={() => {
            focusBpKey(`community:${place}:language`);
            list.setLanguage(ALL_LANGUAGES);
          }}
        />
      )}
      {list.failed.length > 0 && (
        <BpActionRow
          index={rows++}
          restoreKey={`community:${place}:retry`}
          name={t("No answer from {names}.", { names: list.failed.join(", ") })}
          note=""
          action={t("Try again")}
          onPress={() => {
            focusBpKey(`community:${place}:language`);
            list.retry();
          }}
        />
      )}

      {root &&
        createPortal(
          <>
            {picking && (
              <BpPick
                title={t("Language")}
                options={languages}
                value={list.language}
                onPick={list.setLanguage}
                onClose={() => setPicking(false)}
              />
            )}
            {asking && (
              <BpConfirm
                width="760px"
                title={t("Add from this address?")}
                body={t(
                  "{addresses}\n\nPier did not make it and has not checked it. Only go on if you trust the people behind it.",
                  { addresses: asking.address },
                )}
                cancelLabel={t("Cancel")}
                confirmLabel={t("Add")}
                onCancel={() => answer(false)}
                onConfirm={() => answer(true)}
              />
            )}
            {list.offer && (
              <div
                role="dialog"
                aria-modal="true"
                data-bp-dialog
                className="absolute inset-0 z-[70] bg-[var(--bp-void)]"
              >
                <BpOfferPage
                  offer={list.offer}
                  onBack={list.closeOffer}
                  onAccept={() => void list.acceptOffer()}
                />
              </div>
            )}
          </>,
          root,
        )}
    </>
  );
}

/** The same as a page of its own, opened from a page about one of the kinds. */
export function BpCommunityRoom({
  returnKey,
  onBack,
  ...list
}: Props & { returnKey: string; onBack: () => void }) {
  const t = useBpT();
  return (
    <BpRoom title={t("Community add-ons")} returnKey={returnKey} onBack={onBack}>
      <BpCommunityRows {...list} from={0} />
    </BpRoom>
  );
}
