import {
  LIBRARIES_FROM,
  runsCloudStream,
  WORKS_WITH,
  WORKS_WITH_NOTES,
} from "@/lib/addons-store/works-with";
import { useT } from "@/lib/i18n";

/** Which apps' add-ons and libraries Pier can use, as plain lines. */
export function WorksWith() {
  const t = useT();
  const rows = [...WORKS_WITH, { title: "Bring your library from", names: LIBRARIES_FROM }];
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[20px] font-semibold leading-7 text-ink">{t("What works with Pier")}</h2>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-8 gap-y-2 text-[14px] leading-6 max-[700px]:grid-cols-1 max-[700px]:gap-y-0">
        {rows.map((row) => (
          <div key={row.title} className="contents">
            <dt className="text-ink-subtle">{t(row.title)}</dt>
            <dd className="text-ink max-[700px]:mb-2.5">{row.names.join(", ")}</dd>
          </div>
        ))}
      </dl>
      <p className="max-w-[72ch] text-[13px] leading-5 text-ink-subtle">
        {t(WORKS_WITH_NOTES.mihon)}
        {!runsCloudStream() && ` ${t(WORKS_WITH_NOTES.cloudStream)}`}
      </p>
    </section>
  );
}
