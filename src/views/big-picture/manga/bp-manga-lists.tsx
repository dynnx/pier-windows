import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pushBigPicture } from "@/lib/big-picture";
import type { MangaListing } from "@/lib/manga/directory";
import { mangaShelves } from "@/lib/manga/anilist-shelves";
import { observe } from "@/lib/visibility";
import { BP_POSTER_COLUMNS, BpGrid } from "../bp-grid";
import { useBpT } from "../bp-i18n";
import { BpChip, BpChipRow } from "../bp-library-chips";
import { BP_STUDIO_GAP, BpRoom, NOTE } from "../extensions/bp-room";
import { useBpStudio } from "../studio";
import { BpMangaCard } from "./bp-manga-card";
import { useBpMangaLists } from "./use-bp-manga";

const STEP = 48;

// Kept while the app is open, so closing a title comes back to the list it was in.
let last = { shelf: "", shown: STEP };

/** The viewer's manga lists on AniList. A title is moved between them on its own page. */
export function BpMangaLists() {
  const t = useBpT();
  const studio = useBpStudio();
  const { groups } = useBpMangaLists();
  const shelves = useMemo(() => mangaShelves(groups), [groups]);
  const [picked, setPicked] = useState(last.shelf);
  const [shown, setShown] = useState(last.shown);
  const shelf = shelves.find((one) => one.id === picked) ?? shelves[0];
  last = { shelf: picked, shown };

  const open = useCallback(
    (listing: MangaListing) => pushBigPicture({ kind: "manga-title", listing }),
    [],
  );
  const end = useRef<HTMLDivElement | null>(null);
  const total = shelf?.entries.length ?? 0;
  useEffect(() => {
    if (!end.current || shown >= total) return;
    return observe(end.current, (visible) => {
      if (visible) setShown((n) => n + STEP);
    });
  }, [shown, total]);

  return (
    <BpRoom title="AniList">
      {shelf ? (
        <>
          <div data-bp-rail-row={0}>
            <BpChipRow>
              {shelves.map((one) => (
                <BpChip
                  key={one.id}
                  label={one.name ?? t(one.label ?? "")}
                  count={one.entries.length}
                  selected={one.id === shelf.id}
                  autofocus={one.id === shelf.id}
                  restoreKey={`manga-lists:${one.id}`}
                  onSelect={() => {
                    setPicked(one.id);
                    setShown(STEP);
                  }}
                />
              ))}
            </BpChipRow>
          </div>
          <BpGrid
            key={shelf.id}
            columns={BP_POSTER_COLUMNS}
            gap={studio ? BP_STUDIO_GAP : undefined}
          >
            {shelf.entries.slice(0, shown).map(({ listing, read, of }) => (
              <BpMangaCard
                key={listing.key}
                listing={listing}
                row="lists"
                fluid
                caption={read > 0 ? `${read} / ${of ?? "?"}` : undefined}
                progress={read > 0 && of ? read / of : undefined}
                onOpen={open}
              />
            ))}
          </BpGrid>
          <div ref={end} className="h-px w-full" />
        </>
      ) : (
        <p className={NOTE}>{t("Nothing in your AniList manga lists yet.")}</p>
      )}
    </BpRoom>
  );
}
