import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useT } from "@/lib/i18n";
import { applyLibrary, type ImportOutcome } from "@/lib/manga/import/apply";
import { liveLookups } from "@/lib/manga/import/lookups";
import { matchTitles } from "@/lib/manga/import/match";
import { readLibrary } from "@/lib/manga/import/read";
import { hasAnyMangaSource } from "@/lib/manga/sources";
import { ImportError, type ImportedManga, type ImportProblem } from "@/lib/manga/import/types";
import { useMangaShelf } from "@/views/big-picture/phone/use-manga-shelf";
import { ROW_DESC, SettingsModal } from "@/views/settings/kit";
import { SButton } from "@/views/settings/ui";

const PROBLEMS: Record<ImportProblem | "empty" | "offline", string> = {
  unknown: "Pier does not know this file. Choose a backup made by one of the apps above.",
  damaged: "This backup is damaged. Make a new one and try again.",
  locked: "This backup has a password. Make one without a password and try again.",
  "too-big": "This file is too big to be a library backup.",
  empty: "There is no manga in this backup.",
  offline: "The import did not finish, so nothing was added. Check your connection and try again.",
};

type Step =
  | { at: "choose"; problem?: keyof typeof PROBLEMS }
  | { at: "working"; done: number; total: number }
  | {
      at: "done";
      app: string;
      outcome: ImportOutcome;
      missing: ImportedManga[];
      hidden: ImportedManga[];
    };

/** Brings the library of another manga app into this profile. */
export function MangaImportDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const shelf = useMangaShelf();
  const fileRef = useRef<HTMLInputElement>(null);
  const run = useRef<AbortController | null>(null);
  const [step, setStep] = useState<Step>({ at: "choose" });
  useEffect(() => () => run.current?.abort(), []);

  const start = async (file: File) => {
    run.current?.abort();
    const control = new AbortController();
    run.current = control;
    const { signal } = control;
    setStep({ at: "working", done: 0, total: 0 });
    let problem: keyof typeof PROBLEMS = "damaged";
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      // Unpacking holds the page up, so the words above are shown first.
      await new Promise((resolve) => setTimeout(resolve, 50));
      const { app, titles } = readLibrary(bytes);
      if (signal.aborted) return;
      if (titles.length === 0) {
        setStep({ at: "choose", problem: "empty" });
        return;
      }
      problem = "offline";
      setStep({ at: "working", done: 0, total: titles.length });
      const found = await matchTitles(
        titles,
        liveLookups(signal),
        (done, total) => {
          if (!signal.aborted) setStep({ at: "working", done, total });
        },
        signal,
      );
      if (signal.aborted) return;
      setStep({
        at: "done",
        app,
        outcome: applyLibrary(shelf, found.matched),
        missing: found.missing,
        hidden: found.hidden,
      });
    } catch (error) {
      if (signal.aborted) return;
      setStep({ at: "choose", problem: error instanceof ImportError ? error.problem : problem });
    }
  };

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void start(file);
  };

  return (
    <SettingsModal
      open
      onClose={onClose}
      dismissible={step.at !== "working"}
      title={t("Import from another app")}
      width={620}
      sub={
        step.at === "choose"
          ? t("Brings over the manga you follow and the chapter you reached in each.")
          : undefined
      }
      actions={
        step.at === "done" ? (
          <SButton variant="primary" onClick={onClose}>
            {t("Done")}
          </SButton>
        ) : (
          <>
            <SButton onClick={onClose}>{t("Cancel")}</SButton>
            {step.at === "choose" && (
              <SButton variant="primary" onClick={() => fileRef.current?.click()}>
                {t("Choose backup")}
              </SButton>
            )}
          </>
        )
      }
    >
      {step.at === "choose" && (
        <>
          <p className={ROW_DESC}>
            {t(
              "Works with Mihon, Tachiyomi and the apps based on them, Suwayomi, Aidoku, Paperback, Kotatsu, Mangayomi and Tachimanga.",
            )}
          </p>
          <p className={ROW_DESC}>
            {t(
              "Make a backup in the other app, then choose that file here. What is already in your library stays as it is.",
            )}
          </p>
          {step.problem && (
            <p role="alert" className="text-[15.5px] leading-[22px] text-danger">
              {t(PROBLEMS[step.problem])}
            </p>
          )}
        </>
      )}

      {step.at === "working" && (
        <div aria-live="polite" className="flex flex-col gap-2">
          <p className="text-[16.5px] leading-[24px] tabular-nums text-ink">
            {step.total > 0
              ? t("Finding your manga: {done} of {total}", { done: step.done, total: step.total })
              : t("Reading the backup")}
          </p>
          <p className={ROW_DESC}>{t("A big library takes a few minutes. Keep Pier open.")}</p>
        </div>
      )}

      {step.at === "done" && (
        <>
          <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-[16.5px] leading-[24px] text-ink">
            <Count label={t("Added to your library")} n={step.outcome.added} />
            <Count label={t("Already in your library")} n={step.outcome.already} />
            <Count label={t("Reading places brought over")} n={step.outcome.places} />
          </dl>
          {step.app === "Kotatsu" && step.outcome.places > 0 && (
            <p className={ROW_DESC}>
              {t("Kotatsu only saves how far you are in percent, so each chapter is a close guess.")}
            </p>
          )}
          <p className={ROW_DESC}>{t("Categories are not brought over.")}</p>
          {!hasAnyMangaSource() && (
            <p className="text-[16.5px] leading-[24px] text-ink">
              {t("Your library is saved. Add a manga source to start reading.")}
            </p>
          )}
          <Left label={t("Not found. You can still search for these.")} titles={step.missing} />
          <Left
            label={t("Adult titles and novels, which Pier does not list with manga.")}
            titles={step.hidden}
          />
        </>
      )}

      {/* Phones hide files whose ending they don't know, so any file can be chosen. */}
      <input ref={fileRef} type="file" onChange={onFile} className="hidden" />
    </SettingsModal>
  );
}

function Count({ label, n }: { label: string; n: number }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="text-end tabular-nums">{n.toLocaleString()}</dd>
    </>
  );
}

function Left({ label, titles }: { label: string; titles: ImportedManga[] }) {
  if (titles.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[16.5px] font-medium leading-[24px] text-ink">
        {label} ({titles.length.toLocaleString()})
      </h3>
      <ul className={`max-h-[220px] overflow-y-auto ${ROW_DESC}`}>
        {titles.map((one, index) => (
          <li key={index} className="py-0.5">
            {one.title}
          </li>
        ))}
      </ul>
    </section>
  );
}
