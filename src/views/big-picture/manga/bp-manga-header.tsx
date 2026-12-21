import { setReadingSide, type ReadingSide } from "@/lib/manga/comics/use-comics";
import { useProxiedImageSrc } from "@/lib/remote-image-proxy";
import { useBpT } from "../bp-i18n";
import { BpChip, BpChipDivider } from "../bp-library-chips";
import { focusBpKey } from "../extensions/bp-room";
import { useBpStudio } from "../studio";
import { bpMangaFacts } from "./bp-manga-facts";
import { forgetBpManga, useFocusedBpManga } from "./use-bp-manga";

export function BpMangaHeader({ title }: { title: string }) {
  const t = useBpT();
  const studio = useBpStudio();
  const listing = useFocusedBpManga();
  const art = useProxiedImageSrc(listing?.banner ?? listing?.cover);
  return (
    <header className="relative h-[clamp(128px,25vh,300px)] shrink-0 px-[var(--bp-gutter)]">
      {studio && !listing && <h1 className="bp-page-title">{title}</h1>}
      {listing && (
        <div
          key={listing.key}
          className="[animation:bp-fade_var(--bp-dur)_var(--bp-ease)_both] motion-reduce:[animation:none]"
        >
          {art && (
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-0 end-0 top-[calc(var(--bp-page-top)*-1)] w-[62%] bg-cover bg-center opacity-45"
              style={{
                backgroundImage: `url("${art}")`,
                WebkitMaskImage:
                  "linear-gradient(to left, #000 20%, transparent), linear-gradient(to top, transparent, #000 45%)",
                WebkitMaskComposite: "source-in",
              }}
            />
          )}
          <div className="relative flex max-w-[min(62ch,56vw)] flex-col gap-[clamp(4px,0.7vh,10px)]">
            <h1 className="line-clamp-2 font-display text-[clamp(22px,4vh,54px)] font-semibold leading-[1.08] tracking-[-0.02em] text-ink">
              {listing.title}
            </h1>
            <p className="truncate text-[clamp(12px,1.7vh,20px)] font-semibold text-ink-muted [[data-bp-studio]_&]:text-[clamp(13.5px,1.95vh,21px)] [[data-bp-studio]_&]:font-medium">
              {bpMangaFacts(listing, t)}
            </p>
            {listing.synopsis && (
              <p className="line-clamp-3 text-[clamp(12px,1.7vh,20px)] leading-[1.45] text-ink-subtle [[data-bp-studio]_&]:line-clamp-2 [[data-bp-studio]_&]:text-[clamp(13.5px,1.95vh,21px)] [[data-bp-studio]_&]:text-ink-muted">
                {listing.synopsis}
              </p>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

/** Manga or comics: the same page, filled from other sources. */
export function BpSideChips({ side }: { side: ReadingSide }) {
  const t = useBpT();
  const go = (next: ReadingSide) => {
    if (next === side) return;
    forgetBpManga();
    setReadingSide(next);
    // The other side is a page of its own, so the cursor goes to the same chip there.
    requestAnimationFrame(() => focusBpKey(`manga:side:${next}`));
  };
  return (
    <>
      <BpChip
        label={t("Manga")}
        selected={side === "manga"}
        restoreKey="manga:side:manga"
        onSelect={() => go("manga")}
      />
      <BpChip
        label={t("Comics")}
        selected={side === "comics"}
        restoreKey="manga:side:comics"
        onSelect={() => go("comics")}
      />
      <BpChipDivider />
    </>
  );
}
