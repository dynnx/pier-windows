import { useMemo, useRef, useState, type ReactNode } from "react";
import { PickCard } from "@/components/pick-card";
import { Row, RowSkeletonCard, usePosterRow } from "@/components/row";
import { isCardAnimeId } from "@/lib/card-anime";
import { CHRISTMAS_HOME_PICKS } from "@/lib/christmas";
import type { Meta } from "@/lib/cinemeta";
import { useContextMenu } from "@/lib/context-menu";
import { useT, useUiLanguage } from "@/lib/i18n";
import { sizeImageUrl } from "@/lib/img-size";
import { useViewActions } from "@/lib/view";
import {
  bpAnimeAired,
  bpAnimeWhen,
  useBpAnimeDates,
  type BpAnimeDate,
} from "@/views/big-picture/bp-anime-dates";
import { bpHeroArt } from "@/views/big-picture/bp-art";
import { bpRowMix, CHRISTMAS_ROW } from "@/views/big-picture/bp-home-mix";
import type { HomeRow } from "../home-types";
import { DayCard } from "./day-card";
import { NoNames, useMixSizes } from "./home-look";
import { MixRankCard } from "./rank-card";
import { ownWideArt } from "./title-art";
import { EpisodeWideCard, LogoCard } from "./wide-card";

const DAY_LOADING = 6;
/** Episodes looked up at a time. AniList allows only a few requests a minute. */
const EPISODE_PAGE = 25;

/** What every catalog row hands on to its Row. */
export type MixRowProps = {
  title: ReactNode;
  titleExtra?: ReactNode;
  scrollKey: string;
  onEndReached?: () => void;
  onViewAll?: () => void;
};

/** The same list for as long as it holds the same titles. Home filters its rows on every render. */
function useSameMetas(metas: Meta[]): Meta[] {
  const kept = useRef(metas);
  const had = kept.current;
  if (had.length !== metas.length || had.some((meta, i) => meta !== metas[i])) kept.current = metas;
  return kept.current;
}

/** The shape a catalog row of Home has under the Studio look. */
export function CatalogMixRow({
  rowKey,
  shape,
  metas: listed,
  ranked,
  row,
}: {
  rowKey: string;
  shape?: HomeRow["shape"];
  metas: Meta[];
  ranked: boolean;
  row: MixRowProps;
}) {
  const metas = useSameMetas(listed);
  if (ranked) return <RankRow metas={metas} row={row} />;
  if (shape === "posters") return <PosterRow metas={metas} row={row} />;
  if (shape === "wide") return <WideRow metas={metas} row={row} />;
  if (rowKey === CHRISTMAS_ROW) return <FeastRow metas={metas} row={row} />;
  const mix = bpRowMix(rowKey);
  if (mix === "episodes") return <EpisodesRow metas={metas} row={row} />;
  if (mix === "days") return <DaysRow metas={metas} row={row} />;
  if (mix === "big") return <BigRow metas={metas} row={row} />;
  return <PosterRow metas={metas} row={row} />;
}

type Props = { metas: Meta[]; row: MixRowProps };

function PosterRow({ metas, row }: Props) {
  const { poster } = useMixSizes();
  const posters = usePosterRow(poster);
  return (
    <Row {...posters} {...row}>
      {metas.map((meta, i) => (
        <PickCard key={`${meta.id}-${i}`} meta={meta} />
      ))}
    </Row>
  );
}

/** Every title as a wide picture with its logo. */
function WideRow({ metas, row }: Props) {
  const { wide } = useMixSizes();
  return (
    <Row {...row} min={wide} shape="landscape">
      {metas.map((meta, i) => (
        <LogoCard key={`${meta.id}-${i}`} meta={meta} />
      ))}
    </Row>
  );
}

export function RankRow({ metas, row }: { metas: Meta[]; row: Partial<MixRowProps> }) {
  const { rank } = useMixSizes();
  return (
    <Row {...row} onEndReached={undefined} min={rank} shape="rank">
      {metas.slice(0, 10).map((meta, i) => (
        <MixRankCard key={meta.id} meta={meta} rank={i + 1} />
      ))}
    </Row>
  );
}

/** The first title as one wide picture, then posters of the same height. */
function BigRow({ metas, row }: Props) {
  const { big } = useMixSizes();
  const posters = usePosterRow(big);
  // TV cards are wide already, and a title without a wide picture stays a poster.
  if (posters.shape !== "portrait" || !ownWideArt(metas[0])) {
    return <PosterRow metas={metas} row={row} />;
  }
  return (
    <NoNames>
      <Row {...posters} {...row} wideFirst>
        {metas.map((meta, i) =>
          i === 0 ? (
            <LogoCard key={`${meta.id}-0`} meta={meta} width={1280} />
          ) : (
            <PickCard key={`${meta.id}-${i}`} meta={meta} />
          ),
        )}
      </Row>
    </NoNames>
  );
}

/** One wide picture behind the whole row, fading into the page above and below. */
function FeastRow({ metas, row }: Props) {
  const { poster } = useMixSizes();
  const posters = usePosterRow(poster);
  // The Polar Express: its train fills the part of the picture above the posters.
  const scene = CHRISTMAS_HOME_PICKS.find((m) => m.id === "tt0338348") ?? CHRISTMAS_HOME_PICKS[0];
  const art = scene?.background ?? metas.map((m) => ownWideArt(m)).find(Boolean);
  return (
    <div data-mix-feast className="relative pb-2 pt-[150px]">
      <div
        aria-hidden
        className="mix-feast-picture pointer-events-none absolute inset-y-0 -inset-x-[var(--studio-home-x,32px)]"
      >
        {art && (
          <img
            src={bpHeroArt(art)}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="h-full w-full object-cover object-[50%_30%]"
          />
        )}
        <div className="mix-feast-dim absolute inset-0" />
      </div>
      <div className="relative">
        <NoNames>
          <Row {...posters} {...row}>
            {metas.map((meta, i) => (
              <PickCard key={`${meta.id}-${i}`} meta={meta} />
            ))}
          </Row>
        </NoNames>
      </div>
    </div>
  );
}

function EpisodesRow({ metas, row }: Props) {
  const t = useT();
  const lang = useUiLanguage();
  const { wide } = useMixSizes();
  const [shown, setShown] = useState(EPISODE_PAGE);
  const { dateOf, settled } = useBpAnimeDates(metas, shown, "episodes");
  const more = shown < metas.length ? () => setShown((n) => n + EPISODE_PAGE) : row.onEndReached;
  return (
    <Row {...row} onEndReached={more} min={wide} shape="landscape">
      {metas.slice(0, shown).map((meta, i) => {
        const date = dateOf(meta);
        return (
          <EpisodeWideCard
            key={`${meta.id}-${i}`}
            meta={meta}
            banner={date?.banner}
            settled={settled(i)}
            line={bpAnimeAired(date, t, lang)}
          />
        );
      })}
    </Row>
  );
}

/** When a title is next on. A start without a day counts as the end of its month or year. */
function dueAt(date: BpAnimeDate | undefined, now: number): number {
  if (date?.next && date.next.at > now) return date.next.at;
  const start = date?.start;
  if (!start) return Number.POSITIVE_INFINITY;
  if (!start.month) return new Date(start.year + 1, 0, 0).getTime();
  if (!start.day) return new Date(start.year, start.month, 0).getTime();
  return new Date(start.year, start.month - 1, start.day).getTime();
}

function DaysRow({ metas, row }: Props) {
  const t = useT();
  const lang = useUiLanguage();
  const { day } = useMixSizes();
  const { openMeta } = useViewActions();
  const { open } = useContextMenu();
  const { dateOf, settled } = useBpAnimeDates(metas, metas.length, "days");
  // All at once, so no card moves after the row is up.
  const ready = settled(metas.length - 1);
  const ordered = useMemo(() => {
    const now = Date.now();
    return metas
      .map((meta) => ({ meta, date: dateOf(meta), due: dueAt(dateOf(meta), now) }))
      .sort((a, b) => (a.due === b.due ? 0 : a.due - b.due));
  }, [metas, dateOf]);
  return (
    <Row {...row} min={day} shape="cta">
      {!ready
        ? Array.from({ length: DAY_LOADING }, (_, i) => <RowSkeletonCard key={i} shape="cta" />)
        : ordered.map(({ meta, date }) => {
            const when = bpAnimeWhen(date, meta.releaseInfo, t, lang);
            return (
              <DayCard
                key={meta.id}
                poster={meta.poster && sizeImageUrl(meta.poster, 160)}
                day={when.day}
                name={meta.name}
                line={when.line}
                onOpen={() => openMeta(meta, isCardAnimeId(meta.id) ? { exact: true } : undefined)}
                onContextMenu={(e) => open(e, { kind: "meta", meta })}
              />
            );
          })}
    </Row>
  );
}
