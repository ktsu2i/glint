import { useCallback, useEffect, useRef, useState } from "react";
import { useEventListener } from "../../../shared/lib/useEventListener";

export const minScale = 0.4;
export const maxScale = 3;

export type ZoomMode =
  | { kind: "fit-page" }
  | { kind: "fit-width" }
  | { kind: "manual"; value: number };

type StageOptions = {
  scrollResetKey: number | null;
  onClick: (event: MouseEvent, stage: HTMLElement) => void;
  onMouseUp: (stage: HTMLElement) => void;
  onScroll: () => void;
};

export function usePdfStage({ scrollResetKey, onClick, onMouseUp, onScroll }: StageOptions) {
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [zoomMode, setZoomMode] = useState<ZoomMode>({ kind: "fit-page" });
  const [effectiveScale, setEffectiveScale] = useState(1);
  const stageNodeRef = useRef<HTMLDivElement | null>(null);

  // React calls the cleanup instead of passing null, so the node is always there.
  const stageRef = useCallback((node: HTMLDivElement) => {
    stageNodeRef.current = node;
    setStage(node);
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        setStageSize((current) =>
          current.width === width && current.height === height ? current : { width, height },
        );
      }
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      stageNodeRef.current = null;
      setStage(null);
      setStageSize({ width: 0, height: 0 });
    };
  }, []);

  useEventListener(
    stage,
    "wheel",
    (event) => {
      if (!event.ctrlKey) {
        return;
      }
      event.preventDefault();
      setZoomMode((current) => {
        const base = current.kind === "manual" ? current.value : effectiveScale;
        const factor = Math.exp(-event.deltaY * 0.01);
        const next = Math.min(maxScale, Math.max(minScale, base * factor));
        return { kind: "manual", value: next };
      });
    },
    { passive: false },
  );
  useEventListener(stage, "click", (event, node) => onClick(event, node));
  useEventListener(stage, "mouseup", (_event, node) => onMouseUp(node));
  useEventListener(stage, "scroll", () => onScroll());

  useEffect(() => {
    const node = stageNodeRef.current;
    if (scrollResetKey === null || !node) {
      return;
    }
    node.scrollTop = 0;
    node.scrollLeft = 0;
  }, [scrollResetKey]);

  const adjustZoom = useCallback(
    (delta: number) => {
      setZoomMode((current) => {
        const base = current.kind === "manual" ? current.value : effectiveScale;
        const next = Math.min(maxScale, Math.max(minScale, base + delta));
        return { kind: "manual", value: next };
      });
    },
    [effectiveScale],
  );

  return {
    stageRef,
    stageSize,
    zoomMode,
    setZoomMode,
    effectiveScale,
    setEffectiveScale,
    adjustZoom,
  };
}
