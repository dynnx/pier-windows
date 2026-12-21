import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { isAndroid } from "@/lib/platform";
import { pushBpBack } from "../bp-back";
import { setBpFocus } from "../bp-focus-core";
import { BpKeyboardSheet } from "../bp-keyboard-sheet";
import { useBpT } from "../bp-i18n";

type Question = {
  label: string;
  start?: string;
  /** The restore key of the line the ring goes back to. */
  back: string;
  done: (text: string) => void;
};

/**
 * Asks for a short text: a row's new name, a link. Android brings up its own keyboard for the
 * hidden field, and Back leaves things as they were. Elsewhere the on-screen keyboard types
 * into it, where Back is the same as Done.
 */
export function useBpTyping(): { ask: (question: Question) => void; field: ReactNode } {
  const t = useBpT();
  const [question, setQuestion] = useState<Question | null>(null);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement | null>(null);
  const asked = useRef<Question | null>(null);
  const android = isAndroid();

  const ask = useCallback((next: Question) => {
    asked.current = next;
    setText(next.start ?? "");
    setQuestion(next);
    // Right here, because Android shows its keyboard only for a press.
    if (isAndroid()) input.current?.focus();
  }, []);

  const close = useCallback((answer: string | null) => {
    const was = asked.current;
    asked.current = null;
    setQuestion(null);
    input.current?.blur();
    if (!was) return;
    window.setTimeout(() => {
      const line = document.querySelector<HTMLElement>(
        `[data-bp-restore-key="${CSS.escape(was.back)}"]`,
      );
      if (line) setBpFocus(line, { silent: true });
      if (answer !== null) was.done(answer);
    }, 0);
  }, []);

  // The dialog the question came from hands the ring back as it closes, which takes the field's
  // focus with it.
  const asking = question !== null;
  useEffect(() => {
    if (!asking || !android) return;
    const frame = window.requestAnimationFrame(() => input.current?.focus());
    const off = pushBpBack(() => {
      close(null);
      return true;
    });
    return () => {
      window.cancelAnimationFrame(frame);
      off();
    };
  }, [asking, android, close]);

  const done = useCallback(() => close(input.current?.value ?? ""), [close]);

  const root = document.querySelector("[data-bp-root]");
  const content = (
    <>
      <input
        ref={input}
        type="text"
        tabIndex={-1}
        aria-label={question?.label}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          event.stopPropagation();
          done();
        }}
        className="sr-only"
      />
      {question && (
        <div
          data-bp-dialog={android ? "" : undefined}
          className="fixed inset-0 z-[59] flex flex-col items-center bg-[var(--bp-void)] px-[var(--bp-gutter)] pt-[12vh]"
        >
          <p className="text-[clamp(15px,2.2vh,24px)] text-ink-muted">{question.label}</p>
          <p
            role="status"
            className="mt-[1.6vh] min-h-[1.4em] max-w-full break-all text-center text-[clamp(22px,3.6vh,40px)] font-medium text-ink"
          >
            {text}
            <span
              aria-hidden
              className="ms-[3px] inline-block h-[0.95em] w-[2px] translate-y-[0.12em] bg-ink"
            />
          </p>
          {android && <p className="mt-[2vh] text-ink-muted">{t("Press Done on the keyboard.")}</p>}
        </div>
      )}
      {!android && (
        <BpKeyboardSheet
          open={asking}
          onChar={(c) => setText((held) => held + c)}
          onBackspace={() => setText((held) => held.slice(0, -1))}
          onClear={() => setText("")}
          onDone={done}
        />
      )}
    </>
  );
  return { ask, field: root ? createPortal(content, root) : content };
}
