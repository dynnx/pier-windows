import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy, Pencil, RotateCcw } from "lucide-react";
import { Button, IconButton, prefersReducedMotion, Tooltip } from "@/components/studio";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import type { PlayEpisode } from "@/lib/view";
import type { Chat, ChatMessage, LinkTarget, TitleRef } from "./chat-store";
import { ChangesCard } from "./changes-card";
import { ConfirmCard } from "./confirm-card";
import { RichText } from "./rich-text";
import { StepLog } from "./step-log";
import { TitleCards } from "./title-cards";
import { errorText } from "./use-assistant-run";

export type ThreadActions = {
  openTitle: (meta: Meta) => void;
  openLink: (link: LinkTarget) => void;
  chooseSource: (meta: Meta, episode?: PlayEpisode) => void;
  retry: (userMessageId: string) => void;
  edit: (userMessageId: string, text: string) => void;
};

function useCopy(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(id);
  }, [copied]);
  return [
    copied,
    (text: string) => {
      void navigator.clipboard
        ?.writeText(text)
        .then(() => setCopied(true))
        .catch(() => {});
    },
  ];
}

function linkLabel(link: LinkTarget, t: (k: string) => string): string {
  switch (link) {
    case "collections":
      return t("Collections");
    case "downloads":
      return t("Downloads");
    case "library":
      return t("Library");
    case "settings-ai":
      return t("AI settings");
    default:
      return t("Open");
  }
}

function UserMessage({
  message,
  busy,
  actions,
}: {
  message: ChatMessage;
  busy: boolean;
  actions: ThreadActions;
}) {
  const t = useT();
  const [copied, copy] = useCopy();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(message.text);

  if (editing) {
    return (
      <div className="studio-anim-fade-in ms-auto flex w-full max-w-[85%] flex-col gap-2 rounded-[18px] border border-edge bg-elevated p-3">
        <textarea
          data-tv-text-field=""
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              setEditing(false);
              actions.edit(message.id, text);
            }
            if (e.key === "Escape") {
              e.stopPropagation();
              setEditing(false);
            }
          }}
          rows={Math.min(6, Math.max(1, text.split("\n").length))}
          className="w-full resize-none bg-transparent text-[14px] leading-[1.5] text-ink outline-none"
        />
        <div className="flex justify-end gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!text.trim()}
            onClick={() => {
              setEditing(false);
              actions.edit(message.id, text);
            }}
          >
            {t("Send")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="group/msg studio-anim-fade-up flex flex-col items-end gap-1">
      <div className="max-w-[85%] whitespace-pre-wrap rounded-[18px] bg-elevated px-4 py-2.5 text-[14px] leading-[1.55] text-ink [overflow-wrap:anywhere]">
        {message.text}
      </div>
      <div className="flex gap-0.5 opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover/msg:opacity-100">
        <Tooltip label={copied ? t("Copied") : t("Copy")} side="bottom">
          <IconButton
            label={t("Copy")}
            size="sm"
            className="!h-7 !w-7"
            icon={
              copied ? <Check size={13} strokeWidth={2} /> : <Copy size={13} strokeWidth={1.75} />
            }
            onClick={() => copy(message.text)}
          />
        </Tooltip>
        {!busy && (
          <Tooltip label={t("common.edit")} side="bottom">
            <IconButton
              label={t("common.edit")}
              size="sm"
              className="!h-7 !w-7"
              icon={<Pencil size={13} strokeWidth={1.75} />}
              onClick={() => {
                setText(message.text);
                setEditing(true);
              }}
            />
          </Tooltip>
        )}
      </div>
    </div>
  );
}

function AssistantMessage({
  chat,
  message,
  previousUserId,
  isLast,
  compact,
  serviceName,
  actions,
}: {
  chat: Chat;
  message: ChatMessage;
  previousUserId: string | null;
  isLast: boolean;
  compact: boolean;
  serviceName: string;
  actions: ThreadActions;
}) {
  const t = useT();
  const [copied, copy] = useCopy();
  const working = message.status === "working";
  const openRef = (r: TitleRef) =>
    actions.openTitle({ id: r.id, type: r.type, name: r.name, poster: r.poster });

  return (
    <div className="group/msg flex flex-col gap-3">
      {(working || (message.steps?.length ?? 0) > 0) && (
        <StepLog steps={message.steps ?? []} working={working} />
      )}
      {message.text && (
        <div className="studio-anim-fade-in">
          <RichText text={message.text} titles={message.titles} onTitle={openRef} />
        </div>
      )}
      {message.titles && message.titles.length > 0 && (
        <TitleCards titles={message.titles} onOpen={openRef} compact={compact} />
      )}
      {message.changes && message.changes.length > 0 && (
        <ChangesCard chatId={chat.id} messageId={message.id} changes={message.changes} />
      )}
      {message.action?.kind === "download" && (
        <ConfirmCard
          chatId={chat.id}
          messageId={message.id}
          action={message.action}
          onOpenTitle={actions.openTitle}
          onOpenDownloads={() => actions.openLink("downloads")}
          onChooseSource={actions.chooseSource}
        />
      )}
      {message.status === "error" && (
        <div className="studio-anim-fade-in flex flex-wrap items-center gap-2 text-[13px] text-danger">
          <span>{errorText(message.error, serviceName)}</span>
          {previousUserId && (
            <Button
              variant="ghost"
              size="sm"
              icon={<RotateCcw size={13} strokeWidth={2} />}
              onClick={() => actions.retry(previousUserId)}
            >
              {t("common.retry")}
            </Button>
          )}
        </div>
      )}
      {message.status === "stopped" && !message.text && (
        <div className="text-[13px] text-ink-subtle">{t("Stopped.")}</div>
      )}
      {!working && ((message.links?.length ?? 0) > 0 || message.text) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {message.links?.map((link) => (
            <button
              key={link}
              type="button"
              onClick={() => actions.openLink(link)}
              className="inline-flex items-center gap-0.5 rounded-[var(--studio-radius-xs)] text-[12.5px] text-ink-muted underline decoration-ink/20 underline-offset-[3px] transition-colors hover:text-ink hover:decoration-ink/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
            >
              {linkLabel(link, t)}
              <ArrowUpRight size={12} strokeWidth={2} />
            </button>
          ))}
          {message.text && (
            <div
              className={`flex gap-0.5 transition-opacity duration-150 focus-within:opacity-100 group-hover/msg:opacity-100 ${
                isLast ? "" : "opacity-0"
              } ${message.links?.length ? "ms-auto" : "-ms-1.5"}`}
            >
              <Tooltip label={copied ? t("Copied") : t("Copy")} side="bottom">
                <IconButton
                  label={t("Copy")}
                  size="sm"
                  className="!h-7 !w-7"
                  icon={
                    copied ? (
                      <Check size={13} strokeWidth={2} />
                    ) : (
                      <Copy size={13} strokeWidth={1.75} />
                    )
                  }
                  onClick={() => copy(message.text)}
                />
              </Tooltip>
              {previousUserId && (
                <Tooltip label={t("common.retry")} side="bottom">
                  <IconButton
                    label={t("common.retry")}
                    size="sm"
                    className="!h-7 !w-7"
                    icon={<RotateCcw size={13} strokeWidth={1.75} />}
                    onClick={() => actions.retry(previousUserId)}
                  />
                </Tooltip>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** The messages of one chat. Keeps the newest message in view while the reply grows. */
export function ChatThread({
  chat,
  busy,
  compact,
  serviceName,
  actions,
}: {
  chat: Chat;
  busy: boolean;
  compact: boolean;
  serviceName: string;
  actions: ThreadActions;
}) {
  const endRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const last = chat.messages[chat.messages.length - 1];
  const fingerprint = `${chat.id}:${chat.messages.length}:${last?.text.length ?? 0}:${
    last?.steps?.length ?? 0
  }:${last?.titles?.length ?? 0}:${last?.action?.state ?? ""}:${last?.status ?? ""}`;

  useEffect(() => {
    stick.current = true;
  }, [chat.id]);

  useEffect(() => {
    const end = endRef.current;
    const scroller = end?.closest("[data-assistant-scroll]");
    if (!scroller) return;
    const onScroll = () => {
      stick.current = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  // A new message glides into view; text arriving in a reply follows at once so it never lags.
  const seen = useRef({ id: chat.id, count: chat.messages.length });
  useLayoutEffect(() => {
    const grew = seen.current.id === chat.id && chat.messages.length > seen.current.count;
    seen.current = { id: chat.id, count: chat.messages.length };
    if (!stick.current) return;
    const smooth = grew && !prefersReducedMotion();
    endRef.current?.scrollIntoView({ block: "end", behavior: smooth ? "smooth" : "auto" });
  }, [fingerprint, chat.id, chat.messages.length]);

  let lastUserId: string | null = null;
  return (
    <div className="flex flex-col gap-6">
      {chat.messages.map((m, i) => {
        if (m.role === "user") {
          lastUserId = m.id;
          return <UserMessage key={m.id} message={m} busy={busy} actions={actions} />;
        }
        return (
          <AssistantMessage
            key={m.id}
            chat={chat}
            message={m}
            previousUserId={busy ? null : lastUserId}
            isLast={i === chat.messages.length - 1}
            compact={compact}
            serviceName={serviceName}
            actions={actions}
          />
        );
      })}
      <div ref={endRef} aria-hidden className="h-px" />
    </div>
  );
}
