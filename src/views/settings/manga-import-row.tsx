import { useState } from "react";
import { useT } from "@/lib/i18n";
import { MangaImportDialog } from "@/views/manga/manga-import-dialog";
import { BookOpen } from "./icons";
import { SettingRow } from "./kit";
import { SButton } from "./ui";

export function MangaImportRow() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingRow
        icon={<BookOpen size={20} strokeWidth={2.1} className="text-ink-muted" />}
        label={t("Import from another app")}
        desc={t("Brings over the manga you follow and the chapter you reached in each.")}
      >
        <SButton onClick={() => setOpen(true)}>{t("Choose backup")}</SButton>
      </SettingRow>
      {open && <MangaImportDialog onClose={() => setOpen(false)} />}
    </>
  );
}
