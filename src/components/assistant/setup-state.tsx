import { KeyRound } from "lucide-react";
import { Button } from "@/components/studio";
import { useT } from "@/lib/i18n";

/** Shown until an OpenRouter or Groq key is set in Settings, AI. */
export function SetupState({
  onOpenSettings,
  compact,
}: {
  onOpenSettings: () => void;
  compact: boolean;
}) {
  const t = useT();
  return (
    <div
      className={`studio-anim-fade-up mx-auto flex w-full flex-col items-center text-center ${
        compact ? "max-w-[300px] gap-3 py-10" : "max-w-[420px] gap-4 py-16"
      }`}
    >
      <div className="flex flex-col gap-1.5">
        <h2
          data-studio-heading
          className="text-[length:var(--studio-text-section)] font-semibold text-ink"
        >
          {t("Set up the assistant")}
        </h2>
        <p className="text-[13.5px] leading-[1.55] text-ink-muted">
          {t(
            "The assistant uses your own OpenRouter or Groq key, the same one AI search uses. Your chats go only to the service you pick.",
          )}
        </p>
      </div>
      <Button
        variant="primary"
        icon={<KeyRound size={15} strokeWidth={1.75} />}
        onClick={onOpenSettings}
      >
        {t("Open AI settings")}
      </Button>
      <p className="text-[12px] leading-[1.5] text-ink-subtle">
        {t("OpenRouter has free models, so you can try it without paying.")}
      </p>
    </div>
  );
}
