import { ServiceLogo } from "@/components/service-logo";
import { useT } from "@/lib/i18n";
import { SERVICES } from "@/lib/providers/streaming";
import { useSettings, type StreamingService } from "@/lib/settings";

export function StreamingStep() {
  const { settings, toggleStreaming } = useSettings();
  const t = useT();
  const tmdbReady = !!settings.tmdbKey;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-[28px] font-medium leading-tight tracking-tight text-ink">
          {t("Pick what you actually use")}
        </h1>
        <p className="text-[14px] leading-relaxed text-ink-muted">
          {t(
            "Pier pulls the most popular titles each service has right now. Toggle off anything you don't subscribe to.",
          )}
        </p>
      </div>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
        {(Object.keys(SERVICES) as StreamingService[]).map((svc) => {
          const on = settings.streaming[svc];
          return (
            <button
              key={svc}
              onClick={() => toggleStreaming(svc)}
              aria-pressed={on}
              className={`relative flex h-12 items-center justify-center overflow-hidden rounded-xl border px-2 transition-all ${
                on
                  ? "border-ink bg-raised opacity-100"
                  : "border-edge-soft bg-canvas opacity-55 hover:opacity-90"
              }`}
            >
              <ServiceLogo service={svc} height={17} />
            </button>
          );
        })}
      </div>
      {!tmdbReady && (
        <p className="text-[13px] text-ink-subtle">
          {t(
            "These rails activate once a TMDB key is set. You can come back to this anytime in Settings.",
          )}
        </p>
      )}
    </div>
  );
}
