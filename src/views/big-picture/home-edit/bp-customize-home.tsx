import { useState } from "react";
import { Plus, RotateCcw } from "lucide-react";
import {
  addCustomSources,
  addListRow,
  isRowHidden,
  isRowRanked,
  removeListRow,
  renameRow,
  resetHomeRows,
  toggleRowHidden,
  toggleRowNumerals,
} from "@/lib/home-customization";
import { PICKS_BANNER } from "@/lib/home-tiles";
import { useSettings } from "@/lib/settings";
import type { Settings } from "@/lib/settings/types";
import { CHRISTMAS_ROW } from "../bp-home-mix";
import { bpListedRows, moveBpHomeRow, placeBpHomeRow } from "../bp-home-rows";
import { useBpT } from "../bp-i18n";
import { BpsButton, BpsDialog, BpsMenuItem, BpsSettingsGroup, BpsSettingsRow } from "../studio";
import { BpArrangeList, bpLineKey } from "./bp-arrange-list";
import { BpHomePane, BpOver } from "./bp-home-pane";
import { useBpAddRow } from "./use-bp-add-row";
import { useBpHomeEdit } from "./use-bp-home-edit";
import { useBpTyping } from "./use-bp-typing";

const LIST = "home";
const ADD_KEY = "home-rows:add";
const SOURCE = "source-";
const OWN_LIST = "list-";

const FEEDS: { id: Settings["heroFeed"]; label: string }[] = [
  { id: "trending", label: "Trending" },
  { id: "trakt", label: "Trakt" },
  { id: "simkl", label: "Simkl" },
  { id: "classic", label: "Classic" },
];

type Open = { at: "banner" } | { at: "feed" } | { at: "reset" } | { at: "row"; key: string };

/** Settings, Home, Customize home: the same saved layout as on the Mac and the iPhone. */
export function BpCustomizeHome({ onBack }: { onBack: () => void }) {
  const t = useBpT();
  const { settings, update } = useSettings();
  const edit = useBpHomeEdit();
  const { custom, all, rows, christmas, own, nameOf, save } = edit;
  const typing = useBpTyping();
  const [open, setOpen] = useState<Open | null>(null);
  const [land, setLand] = useState<{ key: string; at: number } | null>(null);
  const close = () => setOpen(null);
  // After a closing dialog has handed the ring back.
  const landOn = (key: string) =>
    window.setTimeout(() => setLand({ key, at: Date.now() }), 0);

  const keys = all.map((row) => row.key);
  const listed = bpListedRows(custom, keys, christmas).filter(
    (key) => key !== "home-manga" || own.includes(key),
  );
  const flip = (key: string) => save(toggleRowHidden(custom, key));
  const toTop = (layout: typeof custom, catalog: string[], key: string) =>
    placeBpHomeRow(layout, catalog, christmas, key, 0);

  const addRow = useBpAddRow({
    back: ADD_KEY,
    onSources: (sources) => {
      const added = sources.map((source) => SOURCE + source.id);
      let next = addCustomSources(custom, sources);
      const catalog = [...added.filter((key) => !keys.includes(key)), ...keys];
      for (const key of [...added].reverse()) {
        next = toTop({ ...next, hidden: next.hidden.filter((k) => k !== key) }, catalog, key);
      }
      save(next);
      if (added[0]) landOn(added[0]);
    },
    onList: (id) => {
      const key = OWN_LIST + id;
      const next = addListRow(custom, id);
      const catalog = keys.includes(key) ? keys : [key, ...keys];
      save(toTop({ ...next, hidden: next.hidden.filter((k) => k !== key) }, catalog, key));
      landOn(key);
    },
  });

  const bannerOff = custom.hidden.includes("hero");
  const bannerName = bannerOff
    ? t("Off")
    : !custom.heroSource
      ? t("The title you're on")
      : custom.heroSource === PICKS_BANNER
        ? t("Featured picks")
        : nameOf(custom.heroSource);
  const setBanner = (source: string | null, off = false) => {
    const hidden = custom.hidden.filter((key) => key !== "hero");
    save(off ? { hidden: [...hidden, "hero"] } : { hidden, heroSource: source });
    close();
  };

  // Home numbers its first catalog row by itself, unless somebody asked for a normal one.
  const first = listed.find((key) => rows.has(key) && !isRowHidden(custom, key));
  const numbered = (key: string): boolean => {
    const row = rows.get(key);
    if (!row) return false;
    const auto =
      key === first &&
      settings.homeMode !== "classic" &&
      row.metas.length >= 10 &&
      !edit.plain.includes(key);
    return auto || isRowRanked(custom, row);
  };
  const setNumbered = (key: string, on: boolean) => {
    const row = rows.get(key);
    if (!row) return;
    const plain = edit.plain.filter((k) => k !== key);
    edit.savePlain(on ? plain : [...plain, key]);
    save(isRowRanked(custom, row) === on ? { ...custom } : toggleRowNumerals(custom, key));
  };

  const valueOf = (key: string): string => {
    if (isRowHidden(custom, key)) return t("Hidden");
    const row = rows.get(key);
    if (row && numbered(key) && (row.sourceRow || row.metas.length >= 10)) return t("Top 10");
    return key.startsWith(SOURCE) || key.startsWith(OWN_LIST) ? t("Added by you") : "";
  };

  const rowDialog = (key: string) => {
    const row = rows.get(key);
    const hidden = isRowHidden(custom, key);
    const act = (run: () => void) => () => {
      run();
      close();
    };
    const ranked = numbered(key);
    const short = !row?.sourceRow && (row?.metas.length ?? 0) < 10;
    const inBanner = !bannerOff && custom.heroSource === key;
    return (
      <BpsDialog
        key={key}
        title={nameOf(key)}
        onClose={close}
        actions={<BpsButton onSelect={close}>{t("Cancel")}</BpsButton>}
      >
        <BpsMenuItem
          label={hidden ? t("Show row") : t("Hide row")}
          onSelect={act(() => flip(key))}
        />
        {listed[0] !== key && (
          <BpsMenuItem
            label={t("Move to top")}
            onSelect={act(() => {
              save(toTop(custom, keys, key));
              landOn(key);
            })}
          />
        )}
        {row && (
          <BpsMenuItem
            label={ranked ? t("Show as a normal row") : t("Show as a Top 10 with big numerals")}
            hint={short ? t("Needs at least 10 titles for the Top 10 look") : undefined}
            disabled={short && !ranked}
            onSelect={act(() => setNumbered(key, !ranked))}
          />
        )}
        {row && (
          <BpsMenuItem
            label={t("Show in the top banner")}
            picked={inBanner}
            onSelect={act(() => setBanner(inBanner ? null : key))}
          />
        )}
        <BpsMenuItem
          label={t("Rename row")}
          onSelect={() => {
            close();
            typing.ask({
              label: t("Rename row"),
              start: nameOf(key),
              back: bpLineKey(LIST, key),
              done: (text) =>
                save(renameRow(custom, key, text.trim() === edit.ownName(key) ? "" : text)),
            });
          }}
        />
        {custom.renamed[key] && (
          <BpsMenuItem
            label={t("Reset to original name")}
            onSelect={act(() => save(renameRow(custom, key, "")))}
          />
        )}
        {key.startsWith(SOURCE) && (
          <BpsMenuItem
            danger
            label={t("Delete custom source")}
            onSelect={act(() =>
              save({
                customSources: custom.customSources.filter(({ id }) => SOURCE + id !== key),
                order: custom.order.filter((k) => k !== key),
              }),
            )}
          />
        )}
        {key.startsWith(OWN_LIST) && (
          <BpsMenuItem
            danger
            label={t("Remove from Home")}
            onSelect={act(() => save(removeListRow(custom, key.slice(OWN_LIST.length))))}
          />
        )}
      </BpsDialog>
    );
  };

  return (
    <BpHomePane
      title={t("Customize home")}
      subtitle={
        custom.tilesOn && settings.homeMode !== "classic"
          ? t("These rows are for the normal Home. Your own Home is on now.")
          : undefined
      }
      onBack={onBack}
      actions={
        <>
          <BpsButton
            icon={<Plus aria-hidden size={18} strokeWidth={2} />}
            restoreKey={ADD_KEY}
            onSelect={addRow.open}
          >
            {t("Add a row")}
          </BpsButton>
          <BpsButton
            icon={<RotateCcw aria-hidden size={18} strokeWidth={2} />}
            restoreKey="home-rows:reset"
            onSelect={() => setOpen({ at: "reset" })}
          >
            {t("Reset to default")}
          </BpsButton>
        </>
      }
    >
      <BpsSettingsGroup>
        <BpsSettingsRow
          autofocus
          title={t("Continue Watching")}
          on={!custom.hidden.includes("cw")}
          restoreKey="home-rows:cw"
          onSelect={() => flip("cw")}
        />
        {settings.tmdbKey ? (
          <BpsSettingsRow
            title={t("Collections")}
            on={!custom.hidden.includes("collections")}
            restoreKey="home-rows:collections"
            onSelect={() => flip("collections")}
          />
        ) : null}
        <BpsSettingsRow
          title={t("Top banner")}
          value={bannerName}
          restoreKey="home-rows:banner"
          onSelect={() => setOpen({ at: "banner" })}
        />
        {!bannerOff && custom.heroSource === PICKS_BANNER && (
          <BpsSettingsRow
            title={t("Featured source")}
            value={t(FEEDS.find(({ id }) => id === settings.heroFeed)?.label ?? "Trending")}
            restoreKey="home-rows:feed"
            onSelect={() => setOpen({ at: "feed" })}
          />
        )}
      </BpsSettingsGroup>
      <BpsSettingsGroup title={t("Home rows")}>
        <BpArrangeList
          list={LIST}
          land={land}
          items={listed.map((key) => ({ key, title: nameOf(key), value: valueOf(key) }))}
          onPress={(key) => setOpen({ at: "row", key })}
          onMove={(key, delta) => {
            // The neighbour that counts is the one on screen, also past a row this profile can't have.
            const to = listed.indexOf(key) + delta;
            const next =
              listed.length === bpListedRows(custom, keys, christmas).length
                ? moveBpHomeRow(custom, keys, christmas, key, delta)
                : placeBpHomeRow(
                    custom,
                    keys,
                    christmas,
                    key,
                    bpListedRows(custom, keys, christmas).indexOf(listed[to]),
                  );
            if (next !== custom) save(next);
          }}
        />
      </BpsSettingsGroup>

      <BpOver>
        {open?.at === "row" && rowDialog(open.key)}
        {open?.at === "banner" && (
          <BpsDialog title={t("Top banner")} onClose={close}>
            <BpsMenuItem
              label={t("The title you're on")}
              picked={!bannerOff && !custom.heroSource}
              autofocus={!bannerOff && !custom.heroSource}
              onSelect={() => setBanner(null)}
            />
            <BpsMenuItem
              label={t("Featured picks")}
              picked={!bannerOff && custom.heroSource === PICKS_BANNER}
              autofocus={!bannerOff && custom.heroSource === PICKS_BANNER}
              onSelect={() => setBanner(PICKS_BANNER)}
            />
            <BpsMenuItem
              label={t("Off")}
              picked={bannerOff}
              autofocus={bannerOff}
              onSelect={() => setBanner(null, true)}
            />
            {listed
              .filter((key) => rows.has(key) && key !== CHRISTMAS_ROW)
              .map((key) => (
                <BpsMenuItem
                  key={key}
                  label={nameOf(key)}
                  hint={t("From a row")}
                  picked={!bannerOff && custom.heroSource === key}
                  autofocus={!bannerOff && custom.heroSource === key}
                  onSelect={() => setBanner(key)}
                />
              ))}
          </BpsDialog>
        )}
        {open?.at === "feed" && (
          <BpsDialog title={t("Featured source")} onClose={close}>
            {FEEDS.map(({ id, label }) => (
              <BpsMenuItem
                key={id}
                label={t(label)}
                picked={settings.heroFeed === id}
                autofocus={settings.heroFeed === id}
                onSelect={() => {
                  update({ heroFeed: id });
                  close();
                }}
              />
            ))}
          </BpsDialog>
        )}
        {open?.at === "reset" && (
          <BpsDialog
            title={t("Reset to default")}
            description={t(
              "Rows go back to their first order and names, and rows you added are removed. Your own Home stays.",
            )}
            onClose={close}
            actions={
              <>
                <BpsButton onSelect={close}>{t("Cancel")}</BpsButton>
                <BpsButton
                  onSelect={() => {
                    edit.savePlain([]);
                    save({ ...resetHomeRows(), tiles: custom.tiles, tilesOn: custom.tilesOn });
                    close();
                  }}
                >
                  {t("Reset")}
                </BpsButton>
              </>
            }
          />
        )}
      </BpOver>
      {addRow.node}
      {typing.field}
    </BpHomePane>
  );
}
