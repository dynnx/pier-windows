import { useEffect } from "react";
import { Dropdown } from "@/components/dropdown";
import { Flag } from "@/components/flag";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { chooseSublingLanguages, readSublingLanguages } from "@/lib/subling/host";
import {
  guessNative,
  SUBLING_LANGUAGES,
  useSublingLanguages,
  type SublingLanguages,
} from "@/lib/subling/languages";

const READY_MADE = 6;
const nameOf = (code: string) => SUBLING_LANGUAGES.find(([c]) => c === code)?.[1] ?? code;

function optionsWith(code: string) {
  const known = SUBLING_LANGUAGES.some(([c]) => c === code);
  const list = known || !code ? SUBLING_LANGUAGES : [...SUBLING_LANGUAGES, [code, code] as const];
  return list.map(([value, name]) => ({
    value,
    label: name,
    left: <Flag language={name} size="md" showLabel={false} />,
  }));
}

/**
 * What is being learned and what it is translated to: ready-made pairs for one click, and two
 * lists for any other pair. Saved in Subling, so its own pages and the player follow.
 */
export function SublingLanguagePresets() {
  const t = useT();
  const { settings, update } = useSettings();
  const chosen = useSublingLanguages();
  const native = chosen?.native ?? guessNative();

  useEffect(() => {
    void readSublingLanguages().catch(() => {});
  }, []);

  const choose = (next: SublingLanguages | null) => {
    if (next && !settings.sublingInPlayer) update({ sublingInPlayer: true });
    void chooseSublingLanguages(next);
  };
  // The same language on both sides teaches nothing: the two change places, as in Subling.
  const learn = (learning: string) => {
    if (!learning) return choose(null);
    if (learning !== native) return choose({ learning, native });
    const other = chosen && chosen.learning !== learning ? chosen.learning : "en";
    choose({ learning, native: other === learning ? "es" : other });
  };
  const translateTo = (to: string) => {
    if (!chosen) return;
    choose({ learning: to === chosen.learning ? chosen.native : chosen.learning, native: to });
  };

  const pairs = SUBLING_LANGUAGES.filter(([code]) => code !== native).slice(0, READY_MADE);
  return (
    <div className="flex w-full max-w-[680px] flex-col gap-4">
      <div role="group" aria-label={t("Ready-made choices")} className="flex flex-wrap gap-2">
        {pairs.map(([code, name]) => {
          const on = chosen?.learning === code;
          return (
            <button
              key={code}
              type="button"
              aria-pressed={on}
              onClick={() => learn(code)}
              className={`min-h-11 rounded-[8px] border px-3.5 text-[15px] transition-colors ${
                on
                  ? "border-ink bg-ink text-canvas"
                  : "border-edge-soft text-ink-muted hover:bg-elevated hover:text-ink"
              }`}
            >
              {t("{learning} to {native}", { learning: t(name), native: t(nameOf(native)) })}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="flex min-w-[220px] flex-1 flex-col gap-1.5 text-[14px] text-ink-muted">
          {t("I'm learning")}
          <Dropdown
            ariaLabel={t("I'm learning")}
            value={chosen?.learning ?? ""}
            onChange={learn}
            options={[
              { value: "", label: t("Nothing right now") },
              ...optionsWith(chosen?.learning ?? ""),
            ]}
          />
        </div>
        <div className="flex min-w-[220px] flex-1 flex-col gap-1.5 text-[14px] text-ink-muted">
          {t("Translate to")}
          <Dropdown
            ariaLabel={t("Translate to")}
            value={native}
            disabled={!chosen}
            onChange={translateTo}
            options={optionsWith(native)}
          />
        </div>
      </div>
    </div>
  );
}
