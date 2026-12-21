import {
  LIBRARIES_FROM,
  runsCloudStream,
  WORKS_WITH,
  WORKS_WITH_NOTES,
} from "@/lib/addons-store/works-with";
import { BODY } from "../bp-connect-parts";
import { useBpT } from "../bp-i18n";

const NOTE = "max-w-[72ch] text-[clamp(13px,1.8vh,21px)] text-ink-subtle";

/** Which apps' add-ons and libraries Pier can use. Only text: the cursor stays on the pills above. */
export function BpWorksWith() {
  const t = useBpT();
  return (
    <div className="flex flex-col gap-[clamp(10px,1.6vh,20px)]">
      {WORKS_WITH.map((row) => (
        <p key={row.title} className={`${BODY} text-ink`}>
          <span className="block text-ink-subtle">{t(row.title)}</span>
          {row.names.join(", ")}
        </p>
      ))}
      <p className={`${BODY} text-ink`}>
        <span className="block text-ink-subtle">{t("Bring your library from")}</span>
        {LIBRARIES_FROM.join(", ")}
      </p>
      <p className={NOTE}>
        {t("Import it on the iPhone, the Mac or in the browser. With sync on, it shows up here too.")}{" "}
        {t(WORKS_WITH_NOTES.mihon)}
        {!runsCloudStream() && ` ${t(WORKS_WITH_NOTES.cloudStream)}`}
      </p>
    </div>
  );
}
