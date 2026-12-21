import { useMemo, useState, type CSSProperties } from "react";
import { stillUrl, type PreviewFilm } from "@/lib/first-run/films";
import { useUiLanguage } from "@/lib/i18n";

/**
 * A film's still, fetched at run time by IMDb id. When it cannot load (offline, or the image
 * service is down) a calm gradient in the film's own colours stands in, so nothing looks broken.
 */
export function Still({
  film,
  className = "",
  drift = false,
  style,
  src,
}: {
  film: PreviewFilm;
  className?: string;
  /** The slow Ken Burns drift. */
  drift?: boolean;
  style?: CSSProperties;
  /** Another picture of the same title (a poster), when not the wide still. */
  src?: string;
}) {
  const url = src ?? stillUrl(film.imdb);
  const [failed, setFailed] = useState<string | null>(null);
  const broken = failed === url;
  return (
    <div
      aria-hidden
      data-still={broken ? "fallback" : "image"}
      className={`overflow-hidden ${className}`}
      style={{
        background: `radial-gradient(120% 90% at 30% 25%, ${film.tint[0]}, ${film.tint[1]} 75%)`,
        ...style,
      }}
    >
      {!broken && (
        <img
          src={url}
          alt=""
          draggable={false}
          loading="eager"
          decoding="async"
          onError={() => setFailed(url)}
          className={`h-full w-full object-cover ${drift ? "fr-kb" : ""}`}
        />
      )}
    </div>
  );
}

/** A language's name in Pier's own language: "Japanese", "japonais", "日语". */
export function useLanguageName(): (code: string) => string {
  const ui = useUiLanguage();
  return useMemo(() => {
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames([ui, "en"], { type: "language" });
    } catch {
      names = null;
    }
    return (code: string) => {
      const name = names?.of(code) ?? code;
      return name.charAt(0).toLocaleUpperCase(ui) + name.slice(1);
    };
  }, [ui]);
}
