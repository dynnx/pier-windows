import { useState, type ReactNode } from "react";
import { ContextImageViewer } from "@/components/context-image-viewer";
import { useT } from "@/lib/i18n";
import { largerArtwork } from "@/lib/larger-artwork";
import { useProxiedImageSrc } from "@/lib/remote-image-proxy";

/** The poster or cover of a title's page: pressing it shows the picture over the whole window. */
export function ArtworkButton({
  src,
  title,
  children,
}: {
  src?: string;
  title: string;
  children: ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const preview = useProxiedImageSrc(src);
  if (!src) return <>{children}</>;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${title}: ${t("Full screen")}`}
        className="block w-full cursor-zoom-in text-start"
      >
        {children}
      </button>
      {open && (
        <ContextImageViewer
          image={{ src, originalSrc: largerArtwork(src) ?? src, label: title }}
          preview={preview ?? src}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
