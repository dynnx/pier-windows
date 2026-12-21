import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { formatBytes, formatClock, formatMinutes } from "@/components/player/dvr-modal/utils";
import { recordChoices, recordingOf, recordProblem, type RecordChoice } from "@/lib/dvr/tv-plan";
import { headersFromChannel } from "@/lib/iptv/channel-headers";
import { computeTvgIdCounts, epgProgramsForChannel } from "@/lib/iptv/epg-resolver";
import { channelSources } from "@/lib/iptv/playlist-sources";
import { usePlaylists } from "@/lib/iptv/playlists-store";
import { getCachedPlaylist } from "@/lib/iptv/store";
import type { EpgProgram, IptvChannel, IptvPlaylistSource } from "@/lib/iptv/types";
import { findCurrent } from "@/lib/iptv/xmltv";
import type { PlayerSrc } from "@/lib/view";
import { useEpg, useNowTick } from "@/views/live/hooks/use-epg";
import { useIptvPlaylist } from "@/views/live/hooks/use-iptv-playlist";
import { pushBpBack } from "../bp-back";
import { useBpT } from "../bp-i18n";
import { useBpStudio } from "../studio";
import { setBpFocus } from "../use-bp-focus";
import { useBpRecorder } from "../use-bp-recorder";
import { S_CARD, S_TITLE } from "./bp-player-studio";
import { Chip, Row, useBpSubText } from "./bp-subtitle-parts";

const CARD_GUTTER = { "--bp-gutter": "clamp(20px,2.2vw,44px)" } as CSSProperties;

type Props = { src: PlayerSrc; url: string; onClose: () => void };
type On = { channel: IptvChannel | null; current: EpgProgram | null; next: EpgProgram | null };

/** Records the channel that is on, from here for as long as is picked. */
export function BpPlayerRecord(props: Props) {
  const id = props.src.meta.id.replace(/^iptv:/, "");
  const playlists = usePlaylists();
  const source = useMemo(
    () => channelSources(playlists).find((one) => id.startsWith(`${one.id}::`)) ?? null,
    [playlists, id],
  );
  return source ? (
    <FromGuide {...props} id={id} source={source} />
  ) : (
    <Panel {...props} on={{ channel: null, current: null, next: null }} />
  );
}

function FromGuide({ id, source, ...props }: Props & { id: string; source: IptvPlaylistSource }) {
  const { state } = useIptvPlaylist(source);
  const { index } = useEpg(source);
  const now = useNowTick(30_000);
  const playlist = state.kind === "ready" ? state.playlist : getCachedPlaylist(source.id);
  const channels = playlist?.channels;
  const channel = useMemo(() => channels?.find((one) => one.id === id) ?? null, [channels, id]);
  const counts = useMemo(() => computeTvgIdCounts(channels ?? []), [channels]);
  const { current, next } = useMemo(
    () =>
      channel
        ? findCurrent(epgProgramsForChannel(channel, index, counts), now)
        : { current: null, next: null },
    [channel, index, counts, now],
  );
  return <Panel {...props} on={{ channel, current, next }} />;
}

function Panel({ src, url, on, onClose }: Props & { on: On }) {
  const t = useBpT();
  const studio = useBpStudio();
  const text = useBpSubText();
  const recorder = useBpRecorder();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const claim = useCallback(() => {
    onClose();
    return true;
  }, [onClose]);
  useEffect(() => pushBpBack(claim), [claim]);

  const card = useRef<HTMLDivElement | null>(null);
  const name = on.channel?.name ?? src.meta.name;
  const running = recordingOf(recorder.sessions, name);
  const failed = recorder.sessions.find((one) => one.state === "error" && one.channelName === name);
  // Starting and stopping swap the buttons, so the ring moves to the new first one.
  const runningId = running?.id;
  useEffect(() => {
    const first = card.current?.querySelector<HTMLElement>("[data-bp-autofocus='true']");
    if (first) setBpFocus(first, { silent: true });
  }, [runningId]);
  const choices = useMemo(
    () => recordChoices(on.current, on.next, Date.now()),
    [on.current, on.next],
  );

  const label = (choice: RecordChoice): string => {
    const until =
      choice.endMs &&
      t("Until {time} · {dur}", {
        time: formatClock(choice.endMs),
        dur: formatMinutes(choice.seconds),
      });
    if (choice.kind === "show") return `${t("This show: {title}", { title: choice.label })} · ${until}`;
    if (choice.kind === "both")
      return `${t("This and next: + {title}", { title: choice.label })} · ${until}`;
    return t(choice.label);
  };
  const run = (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    work()
      .catch((error: unknown) =>
        setProblem(t(recordProblem(error instanceof Error ? error.message : String(error)))),
      )
      .finally(() => setBusy(false));
  };
  const start = (choice: RecordChoice) =>
    run(async () => {
      if (failed) recorder.dismiss(failed.id);
      await recorder.record(
        on.channel
          ? { url: on.channel.url, channel: name, headers: headersFromChannel(on.channel) }
          : { url, channel: name, headers: src.headers },
        choice,
      );
    });

  const shows = choices.filter((one) => one.kind === "show" || one.kind === "both");
  const lengths = choices.filter((one) => one.kind === "length" || one.kind === "open");
  const told = problem ?? (failed && !running ? t(recordProblem(failed.error)) : null);

  return (
    <div
      data-bp-dialog
      role="dialog"
      aria-modal="true"
      aria-label={t("Record")}
      className={`absolute inset-0 flex items-end justify-center ${studio ? "bg-black/40" : "bg-[var(--bp-void)]/50"} p-[clamp(14px,2.4vh,40px)] [animation:bp-fade_var(--bp-dur)_var(--bp-ease)_backwards] motion-reduce:[animation:none]`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={card}
        style={CARD_GUTTER}
        className={
          studio
            ? `${S_CARD} w-[min(94vw,1500px)] px-[var(--bp-gutter)] py-[clamp(18px,2.6vh,36px)]`
            : "flex w-[min(94vw,1500px)] flex-col rounded-[var(--bp-r-lg)] border border-[var(--bp-edge)] bg-[var(--bp-void)] px-[var(--bp-gutter)] py-[clamp(18px,2.4vh,36px)]"
        }
      >
        <h2
          className={
            studio
              ? `${S_TITLE} mb-[clamp(4px,0.6vh,10px)]`
              : "mb-[clamp(8px,1vh,16px)] font-display text-[clamp(20px,2.9vh,38px)] font-semibold leading-[1.1] tracking-[-0.02em] text-ink"
          }
        >
          {running ? t("Recording") : t("Record")}
        </h2>
        {running ? (
          <>
            <p className={text.muted}>
              {[running.programTitle, formatMinutes(running.elapsedSec), formatBytes(running.bytesWritten)]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <Row key="stop">
              <Chip
                label={t("Stop recording")}
                seed
                onPress={() => run(() => recorder.stop(running.id))}
              />
            </Row>
          </>
        ) : (
          <>
            {shows.map((choice, i) => (
              <Row key={choice.id}>
                <Chip label={label(choice)} seed={i === 0} onPress={() => start(choice)} />
              </Row>
            ))}
            <Row key="lengths">
              {lengths.map((choice, i) => (
                <Chip
                  key={choice.id}
                  label={label(choice)}
                  seed={!shows.length && i === 0}
                  onPress={() => start(choice)}
                />
              ))}
            </Row>
          </>
        )}
        {told && (
          <p role="status" className={text.muted}>
            {told}
          </p>
        )}
      </div>
    </div>
  );
}
