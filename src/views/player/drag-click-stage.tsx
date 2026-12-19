import type { HoldSpeed } from "./hooks/use-hold-speed";
import type { TouchSurface } from "./hooks/use-touch-gestures";

export function DragClickStage(props: {
  drawMode: boolean;
  pipMode: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
  onWheelVolume?: (deltaY: number) => void;
  holdSpeed?: HoldSpeed;
  touch?: TouchSurface;
}) {
  const { drawMode, pipMode, onClick, onDoubleClick, onWheelVolume, holdSpeed, touch } = props;
  return (
    <div
      ref={touch?.ref}
      data-player-click-stage
      data-touch-gestures={touch?.active || undefined}
      className={`pointer-events-auto absolute inset-0 z-[3] ${touch?.active ? "touch-none select-none [-webkit-touch-callout:none]" : ""}`}
      style={touch?.dim ? { backgroundColor: `rgb(0 0 0 / ${touch.dim})` } : undefined}
      onWheel={(e) => {
        if (drawMode || pipMode) return;
        if (e.ctrlKey || e.metaKey) return;
        // A wheel tilted sideways says nothing about the sound.
        if (e.deltaY) onWheelVolume?.(e.deltaY);
      }}
      onPointerDown={holdSpeed?.onPointerDown}
      onPointerUp={holdSpeed?.onPointerUp}
      onPointerCancel={holdSpeed?.onPointerCancel}
      onLostPointerCapture={holdSpeed?.onLostPointerCapture}
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (drawMode || pipMode) return;
        if (e.button !== 0) return;
        const startX = e.clientX;
        const startY = e.clientY;
        const startTime = Date.now();
        let dragStarted = false;
        const onMove = (ev: MouseEvent) => {
          if (dragStarted) return;
          if (Date.now() - startTime < 150) return;
          const dx = Math.abs(ev.clientX - startX);
          const dy = Math.abs(ev.clientY - startY);
          if (dx > 8 || dy > 8) {
            dragStarted = true;
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
            // The pressure that started a window drag is not a speed hold.
            holdSpeed?.cancel();
            import("@tauri-apps/api/window")
              .then(({ getCurrentWindow }) => getCurrentWindow().startDragging())
              .catch(() => {});
          }
        };
        const onUp = () => {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          if (!dragStarted && !holdSpeed?.consumeClick()) onClick();
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      }}
      onDoubleClick={(e) => {
        if (e.target !== e.currentTarget) return;
        if (drawMode || pipMode) return;
        onDoubleClick();
      }}
    />
  );
}
