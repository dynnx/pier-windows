import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { EBook } from "@/lib/ebook/api";
import { useSavedBooks } from "@/lib/ebook/saved-books";
import { useDownloads } from "@/lib/download/downloads-store";
import { pushBigPicture } from "@/lib/big-picture";
import { useMangaDownloadGroups } from "@/lib/manga-downloads";
import { useMangaProgressList } from "@/lib/manga-progress";
import type { MangaListing } from "@/lib/manga/directory";
import { splitRouted } from "@/lib/manga/source-match";
import type { MangaProvider } from "@/lib/manga/types";
import type { MangaChapter } from "@/lib/manga/model";
import { setOfflineByChoice, useOffline, useOfflineByChoice } from "@/lib/offline-mode";
import { useTabLocked } from "@/lib/parental";
import { useActiveKid, useProfiles } from "@/lib/profiles";
import { readResumeMs } from "@/lib/resume";
import {
  savedChapters,
  savedManga,
  savedPlace,
  savedVideos,
  type SavedTitle,
} from "@/lib/saved-titles";
import { useSettings } from "@/lib/settings";
import { useDownloadActions } from "@/views/downloads/download-actions";
import { BpActionRow } from "../bp-action-row";
import { useBpT } from "../bp-i18n";
import { BpChip, BpChipRow } from "../bp-library-chips";
import { BpBookPage } from "../books/bp-book-page";
import { BookRow, BookTile } from "../books/bp-book-tile";
import { BpRoom, bpRootElement, focusBpKey, useBpWork } from "../extensions/bp-room";
import { BpMangaReader } from "../manga/bp-manga-reader";

type First = "video" | "manga" | "book";

type Reading = { title: SavedTitle; chapters: MangaChapter[]; index: number; page: number };

const nothing = async () => [];

/** The pages are on this device, so the source is never asked. */
const SAVED: MangaProvider = {
  id: "saved",
  name: "",
  popular: nothing,
  search: nothing,
  detail: async () => null,
  chapters: nothing,
  pageUrls: nothing,
};

/**
 * A page that needs the internet. Without it, what is saved stands in its place;
 * the page comes back by itself, but never under someone who is reading.
 */
export function BpOfflineSwitch({ first, children }: { first: First; children: ReactNode }) {
  const offline = useOffline();
  const kid = useActiveKid() !== null;
  const [reading, setReading] = useState(false);
  // What is saved carries no age rating, so a kid's profile keeps its own pages.
  if (kid || (!offline && !reading)) return children;
  return <BpOffline first={first} onReading={setReading} />;
}

function BpOffline({ first, onReading }: { first: First; onReading: (on: boolean) => void }) {
  const t = useBpT();
  const { settings } = useSettings();
  const profile = useProfiles().activeId ?? "default";
  const { play } = useDownloadActions();
  const byChoice = useOfflineByChoice();
  const locked = useTabLocked("manga");
  const groups = useMangaDownloadGroups();
  const progress = useMangaProgressList();
  const videos = savedVideos(useDownloads());
  const manga = settings.mangaEnabled && !locked ? savedManga(groups) : [];
  const kept = useSavedBooks();
  const books = locked ? [] : kept.map((one) => one.book);
  const work = useBpWork((error) => t(error instanceof Error ? error.message : String(error)));

  const [opened, setOpened] = useState<{ title: string; key: string } | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [book, setBook] = useState<{ book: EBook; key: string } | null>(null);
  const title = [...videos, ...manga].find((one) => one.key === opened?.title);
  const busy = !!reading || !!book;
  useEffect(() => {
    onReading(busy);
    return () => onReading(false);
  }, [busy, onReading]);

  const amount = (one: SavedTitle): string => {
    const n = one.parts.length;
    if (one.kind === "manga") return n === 1 ? t("{n} chapter", { n }) : t("{n} chapters", { n });
    if (!one.parts[0].watchAs) return "";
    return n === 1 ? one.parts[0].label : t("{n} episodes", { n });
  };
  // The tile for books does for anything with a cover and two lines of words.
  const asTile = (one: SavedTitle): EBook => ({
    id: one.key,
    source: "source",
    title: one.title,
    authors: [amount(one)].filter(Boolean),
    cover: one.poster,
    description: "",
    genres: [],
  });

  const open = (one: SavedTitle, partId: string) => {
    if (one.kind === "video") {
      const as = one.parts.find((part) => part.id === partId)?.watchAs;
      void work.run(partId, async () => {
        await play(partId, readResumeMs(one.id, as?.season, as?.episode) > 0);
        return null;
      });
      return;
    }
    const group = groups.find((held) => held.key === one.id);
    if (!group) return;
    const chapters = savedChapters(group);
    const place = progress.find((entry) => entry.id === one.id);
    setReading({
      title: one,
      chapters,
      index: Math.max(
        0,
        chapters.findIndex((chapter) => chapter.id === partId),
      ),
      page: place?.chapterId === partId && !place.completed ? Math.max(0, place.page - 1) : 0,
    });
  };

  /** Where watching or reading goes on, else the beginning. */
  const nextPart = (one: SavedTitle): string => {
    if (one.kind === "video") {
      const started = one.parts.find(
        ({ watchAs }) => readResumeMs(one.id, watchAs?.season, watchAs?.episode) > 0,
      );
      return (started ?? one.parts[0]).id;
    }
    const group = groups.find((held) => held.key === one.id);
    const chapters = group ? savedChapters(group) : [];
    const index = savedPlace(
      chapters,
      progress.find((entry) => entry.id === one.id),
    );
    return (chapters[index] ?? { id: one.parts[0].id }).id;
  };

  const shelves = [
    { kind: "video" as const, name: t("Movies and shows"), titles: videos },
    { kind: "manga" as const, name: t("Manga"), titles: manga },
    { kind: "book" as const, name: t("Books"), titles: [] as SavedTitle[] },
  ].sort((a, b) => Number(b.kind === first) - Number(a.kind === first));
  const none = !videos.length && !manga.length && !books.length;

  const listing = (one: SavedTitle): MangaListing => ({
    key: `s:${one.id}`,
    id: 0,
    title: one.title,
    altTitles: [],
    cover: one.poster,
    genres: [],
  });
  const root = bpRootElement();
  let rows = 1;

  return (
    <>
      <BpRoom
        title={byChoice ? t("Offline mode is on") : t("You're offline")}
        note={
          none
            ? t("Nothing is saved on this TV yet.")
            : byChoice
              ? undefined
              : t("Everything comes back by itself when the internet does.")
        }
        status={work.status}
        hidden={!!title || busy}
      >
        <div data-bp-rail-row={0}>
          <BpChipRow>
            <BpChip
              label={t("Downloads")}
              restoreKey="offline:downloads"
              autofocus={none}
              onSelect={() => pushBigPicture({ kind: "more-downloads" })}
            />
            {byChoice && (
              <BpChip
                label={t("Go online")}
                restoreKey="offline:online"
                onSelect={() => setOfflineByChoice(false)}
              />
            )}
          </BpChipRow>
        </div>
        {shelves.map(({ kind, name, titles }) => {
          if (kind === "book")
            return (
              books.length > 0 && (
                <BookRow key={kind} index={rows++} title={name}>
                  {books.map((one) => (
                    <BookTile
                      key={one.id}
                      book={one}
                      profile={profile}
                      row="offline"
                      onOpen={(held, key) => setBook({ book: held, key })}
                    />
                  ))}
                </BookRow>
              )
            );
          return (
            titles.length > 0 && (
              <BookRow key={kind} index={rows++} title={name}>
                {titles.map((one) => (
                  <BookTile
                    key={one.key}
                    book={asTile(one)}
                    profile={profile}
                    row="offline"
                    onOpen={(_, key) =>
                      one.parts.length === 1
                        ? open(one, one.parts[0].id)
                        : setOpened({ title: one.key, key })
                    }
                  />
                ))}
              </BookRow>
            )
          );
        })}
      </BpRoom>
      {title && (
        <BpRoom
          title={title.title}
          note={amount(title)}
          status={work.status}
          hidden={busy}
          returnKey={opened?.key}
          onBack={() => setOpened(null)}
        >
          <BpActionRow
            index={0}
            restoreKey="offline:next"
            name={title.kind === "video" ? t("Play") : t("Read")}
            note={title.parts.find((part) => part.id === nextPart(title))?.label ?? ""}
            action=""
            onPress={() => open(title, nextPart(title))}
          />
          {title.parts.map((part, i) => (
            <BpActionRow
              key={part.id}
              index={i + 1}
              restoreKey={`offline:part:${part.id}`}
              name={part.label}
              note=""
              action={title.kind === "video" ? t("Play") : t("Read")}
              busy={work.busy === part.id}
              onPress={() => open(title, part.id)}
            />
          ))}
        </BpRoom>
      )}
      {book && (
        <BpBookPage
          listed={book.book}
          profile={profile}
          returnKey={book.key}
          onRead={() => {}}
          onBack={() => setBook(null)}
        />
      )}
      {reading &&
        root &&
        createPortal(
          <BpMangaReader
            listing={listing(reading.title)}
            source={{
              // The place in the book is kept under the source it came from.
              id: splitRouted(reading.title.id)?.source ?? SAVED.id,
              name: SAVED.name,
              provider: SAVED,
              manga: {
                id: reading.title.id,
                title: reading.title.title,
                cover: reading.title.poster,
              },
              chapters: reading.chapters,
            }}
            start={{ index: reading.index, page: reading.page, total: 0 }}
            rows={[]}
            choiceFor={() => null}
            onSource={() => {}}
            labelSource={() => ""}
            onClose={() => {
              setReading(null);
              requestAnimationFrame(() =>
                focusBpKey(opened ? "offline:next" : `offline:${reading.title.key}`),
              );
            }}
          />,
          root,
        )}
    </>
  );
}
