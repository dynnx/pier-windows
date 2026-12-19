import { useMemo, useState } from "react";
import { Button, SegmentedPills } from "@/components/studio";
import { Avatar } from "@/components/together-modal/avatar";
import { FriendInvitePicker } from "@/components/together-modal/friend-invite-picker";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { buildInviteUrl } from "@/lib/together/invite";
import { RELAY_SYNC_STATUS_VERSION } from "@/lib/together/protocol";
import { useTogether } from "@/lib/together/provider";
import { isSimpleCode, showCode } from "@/lib/together/simple";
import { useSelfIdentity } from "@/lib/together/use-self-identity";
import { useView } from "@/lib/view";
import { TogetherChat } from "./together-chat";
import { LABEL, More, SwitchRow } from "./together-parts";

/** In a room: the code, the link, who is here, the chat. */
export function TogetherRoom({ room }: { room: string }) {
  const { snapshot, clientId } = useTogether();
  const { settings } = useSettings();
  const t = useT();
  const { topKind } = useView();
  const simple = isSimpleCode(room);
  const alone = snapshot.participants.length < 2;
  const canReturn = !!snapshot.syncState?.mediaId && topKind !== "player";
  return (
    <>
      <Invite room={room} alone={alone} />
      {canReturn && <NowWatching />}
      <People />
      <TogetherChat />
      <div className="flex flex-col">
        {!simple && settings.togetherRelayUrl && (
          <More title={t("Invite friends")}>
            <FriendInvitePicker
              room={room}
              relayUrl={settings.togetherRelayUrl}
              mediaTitle={snapshot.syncState?.mediaTitle ?? undefined}
            />
          </More>
        )}
        <More title={t("Room options")}>
          <RoomOptions host={snapshot.hostClientId === clientId} />
        </More>
      </div>
    </>
  );
}

function Invite({ room, alone }: { room: string; alone: boolean }) {
  const { settings } = useSettings();
  const t = useT();
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const code = showCode(room);
  const link = useMemo(
    () => buildInviteUrl(settings.togetherRelayUrl, room),
    [settings.togetherRelayUrl, room],
  );
  const copy = async (what: "code" | "link", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied((now) => (now === what ? null : now)), 1600);
    } catch {
      /* the code and the link are on screen to copy by hand */
    }
  };
  const row = "flex items-center gap-3";
  const button = "w-[92px] text-[13px]";
  return (
    <section className="flex flex-col gap-3">
      {alone && (
        <p className="text-[15px] leading-5 text-ink-muted">
          {t("Send a friend the code or the link.")}
        </p>
      )}
      <div className={row}>
        <div className="min-w-0 flex-1">
          <p className={LABEL}>{t("Code")}</p>
          <p
            dir="ltr"
            className="select-all text-start font-mono text-[26px] font-semibold leading-8 tracking-[0.06em] text-ink"
          >
            {code}
          </p>
        </div>
        <Button
          size="sm"
          className={button}
          aria-label={t("Copy room code")}
          onClick={() => void copy("code", code)}
        >
          {copied === "code" ? t("Copied") : t("Copy")}
        </Button>
      </div>
      <div className={row}>
        <div className="min-w-0 flex-1">
          <p className={LABEL}>{t("Link")}</p>
          <p dir="ltr" className="select-all truncate text-start text-[15px] leading-6 text-ink">
            {link}
          </p>
        </div>
        <Button
          size="sm"
          variant={alone ? "primary" : "secondary"}
          className={button}
          aria-label={t("Copy invite link")}
          onClick={() => void copy("link", link)}
        >
          {copied === "link" ? t("Copied") : t("Copy")}
        </Button>
      </div>
    </section>
  );
}

function NowWatching() {
  const { snapshot, closeModal } = useTogether();
  const { openPicker } = useView();
  const t = useT();
  const media = snapshot.syncState;
  if (!media?.mediaId) return null;
  const open = () => {
    if (!media.mediaId) return;
    const meta: Meta = {
      id: media.mediaId,
      type: media.episode ? "series" : "movie",
      name: media.mediaTitle ?? "Now playing",
      poster: media.posterUrl ?? undefined,
    };
    openPicker(meta, media.episode ?? undefined, { autoPlay: true });
    closeModal();
  };
  return (
    <section className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className={LABEL}>{t("Now watching")}</p>
        <p className="truncate text-[15px] leading-6 text-ink">
          {media.mediaTitle ?? t("Untitled")}
          {media.episode && (
            <span className="text-ink-muted">
              {" "}
              {t("S{season} · E{episode}", {
                season: media.episode.imdbSeason ?? media.episode.season,
                episode: String(media.episode.imdbEpisode ?? media.episode.episode).padStart(
                  2,
                  "0",
                ),
              })}
            </span>
          )}
        </p>
      </div>
      <Button size="sm" variant="primary" className="w-[92px] text-[13px]" onClick={open}>
        {t("Watch")}
      </Button>
    </section>
  );
}

function People() {
  const { snapshot, clientId } = useTogether();
  const { avatar, color } = useSelfIdentity();
  const t = useT();
  const people = useMemo(
    () => snapshot.participants.slice().sort((a, b) => a.joinedAt - b.joinedAt),
    [snapshot.participants],
  );
  return (
    <section>
      <h3 className={`${LABEL} pb-1`}>{t("People")}</h3>
      <ul className="flex flex-col">
        {people.map((p) => {
          const self = p.id === clientId;
          const notes = [
            self && t("You"),
            p.id === snapshot.hostClientId && t("Host"),
            p.away && t("Away"),
          ].filter(Boolean);
          return (
            <li key={p.id} className="flex h-10 items-center gap-3">
              <Avatar
                name={p.name}
                src={self ? avatar : (p.avatar ?? null)}
                color={self ? color : (p.color ?? null)}
                size={26}
              />
              <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{p.name}</span>
              {notes.length > 0 && (
                <span className="shrink-0 text-[14px] text-ink-muted">{notes.join(" · ")}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type DropPolicy = "keep-playing" | "auto" | "always";

function RoomOptions({ host }: { host: boolean }) {
  const { snapshot } = useTogether();
  const { settings, update } = useSettings();
  const t = useT();
  const canHold = (snapshot.relayVersion ?? 0) >= RELAY_SYNC_STATUS_VERSION;
  return (
    <>
      {host && (
        <>
          <SwitchRow
            title={t("Only I control playback")}
            checked={settings.togetherHostOnlyControls}
            onChange={(v) => update({ togetherHostOnlyControls: v })}
          />
          <SwitchRow
            title={t("Start when everyone is ready")}
            checked={settings.togetherAutoStart}
            onChange={(v) => update({ togetherAutoStart: v })}
          />
          <SwitchRow
            title={t("Guests pick their own source")}
            checked={settings.togetherGuestsPick}
            onChange={(v) => update({ togetherGuestsPick: v })}
          />
        </>
      )}
      <SwitchRow
        title={t("Keep chat history open")}
        checked={settings.togetherChatHistoryOpen}
        onChange={(v) => update({ togetherChatHistoryOpen: v })}
      />
      <SwitchRow
        title={t("Show cursors")}
        checked={settings.togetherShareCursors}
        onChange={(v) => update({ togetherShareCursors: v })}
      />
      {host && canHold && (
        <div className="flex flex-col gap-2 py-1.5">
          <span className="text-[15px] leading-5 text-ink">{t("When someone drops")}</span>
          <SegmentedPills<DropPolicy>
            label={t("When someone drops")}
            className="w-full"
            options={[
              { id: "keep-playing", label: t("Keep playing") },
              { id: "auto", label: t("Automatic") },
              { id: "always", label: t("Always wait") },
            ]}
            value={settings.togetherDropPolicy}
            onChange={(v) => update({ togetherDropPolicy: v })}
          />
        </div>
      )}
    </>
  );
}
