import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { readStorageValue, STORAGE_KEYS, writeStorageJson } from "../utils/storage";

export function useResizableSidebar(
  minWidth = 280,
  maxWidth = 620,
  defaultWidth = 340,
) {
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = readStorageValue<number>(STORAGE_KEYS.PROBLEM_SIDEBAR_WIDTH, defaultWidth);
    return typeof saved === "number" && Number.isFinite(saved)
      ? Math.max(minWidth, Math.min(maxWidth, saved))
      : defaultWidth;
  });
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1280,
  );
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);

  const getEffectiveMax = useCallback(
    (vw: number) => Math.max(minWidth, Math.min(maxWidth, vw - 360)),
    [minWidth, maxWidth],
  );

  const startResizing = useCallback((e: ReactMouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  const stopResizing = useCallback(() => {
    setIsResizing(false);
  }, []);

  const resize = useCallback(
    (e: MouseEvent) => {
      if (!isResizing) return;
      const clamped = Math.max(minWidth, Math.min(getEffectiveMax(window.innerWidth), e.clientX));
      setSidebarWidth(clamped);
      writeStorageJson(STORAGE_KEYS.PROBLEM_SIDEBAR_WIDTH, clamped);
    },
    [isResizing, minWidth, getEffectiveMax],
  );

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!isResizing) return;
    window.addEventListener("mousemove", resize);
    window.addEventListener("mouseup", stopResizing);
    window.addEventListener("blur", stopResizing);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    return () => {
      window.removeEventListener("mousemove", resize);
      window.removeEventListener("mouseup", stopResizing);
      window.removeEventListener("blur", stopResizing);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, resize, stopResizing]);

  const resizeBy = useCallback(
    (delta: number) => {
      setSidebarWidth((prev) => {
        const clamped = Math.max(minWidth, Math.min(getEffectiveMax(window.innerWidth), prev + delta));
        writeStorageJson(STORAGE_KEYS.PROBLEM_SIDEBAR_WIDTH, clamped);
        return clamped;
      });
    },
    [minWidth, getEffectiveMax],
  );

  const effectiveWidth = Math.max(minWidth, Math.min(sidebarWidth, getEffectiveMax(viewportWidth)));
  return {
    sidebarWidth: effectiveWidth,
    minWidth,
    maxWidth: getEffectiveMax(viewportWidth),
    sidebarRef,
    startResizing,
    resizeBy,
    isResizing,
  };
}
