import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { settle } from "../lib/sheetDrag";

/** Length of the close slide (ms); matches .sheet.closing in styles.css. */
export const SHEET_CLOSE_MS = 200;

/**
 * Bottom sheet with a scrim; closes on scrim tap or Escape. Drag the handle or title area: down to close,
 * up to expand to nearly full height (lib/sheetDrag.ts decides where it settles).
 */
export function Sheet({
  title,
  hideTitle,
  subtitle,
  onClose,
  action,
  titleExtra,
  className,
  style,
  children,
}: {
  /** Inline style on the wrapper (e.g. theme variables). */
  style?: CSSProperties;
  /** Extra class on the sheet's wrapper (e.g. a theme). */
  className?: string;
  title: string;
  /** Keep the title for screen readers only (no heading shown). */
  hideTitle?: boolean;
  /** Shown at the right end of the title row (e.g. a toggle). */
  action?: ReactNode;
  /** Shown right after the title (e.g. the streak on the calendar). */
  titleExtra?: ReactNode;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; h: number; dy: number; vy: number; on: boolean } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [closing, setClosing] = useState(false);

  const close = () => {
    setClosing(true);
    setTimeout(onClose, SHEET_CLOSE_MS);
  };
  const apply = (dy: number) => {
    const el = sheet.current;
    if (!el || !drag.current) return;
    if (dy >= 0) {
      el.style.transform = `translateY(${dy}px)`;
      el.style.height = "";
    } else {
      const max = (el.parentElement?.clientHeight ?? window.innerHeight) - 16;
      el.style.transform = "";
      el.style.maxHeight = "none";
      el.style.height = `${Math.min(max, drag.current.h - dy)}px`;
    }
  };
  const onDown = (e: PointerEvent) => {
    // controls in the title row (e.g. the calendar's toggle) stay tappable
    if ((e.target as HTMLElement).closest("button, input, label, a, select, textarea")) return;
    drag.current = { y: e.clientY, t: Date.now(), h: sheet.current?.offsetHeight ?? 0, dy: 0, vy: 0, on: false };
    // claim the pointer now, so a fast first move that leaves the grab area still drags
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dy) < 4) return;
      d.on = true;
      sheet.current?.classList.add("dragging");
    }
    const now = Date.now();
    const dt = Math.max(1, now - d.t);
    d.vy = (dy - d.dy) / dt;
    d.dy = dy;
    d.t = now;
    apply(dy);
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    const el = sheet.current;
    if (!d?.on || !el) return;
    el.classList.remove("dragging");
    el.style.transform = "";
    el.style.height = "";
    el.style.maxHeight = "";
    const where = settle(d.dy, d.vy, expanded);
    if (where === "close") close();
    else if (where === "expand") setExpanded(true);
    else if (where === "collapse") setExpanded(false);
  };

  const heading = titleExtra ? (
    <div className="sheet-title-row">
      <h2 className="sheet-title">{title}</h2>
      {titleExtra}
    </div>
  ) : (
    <h2 className="sheet-title">{title}</h2>
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    // (Escape and the scrim close at once; a drag slides the sheet out first)
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className={className ? `sheet-wrap ${className}` : "sheet-wrap"}
      style={style}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={closing ? "sheet-scrim closing" : "sheet-scrim"} onClick={onClose} />
      <div
        ref={sheet}
        className={`sheet${expanded ? " expanded" : ""}${closing ? " closing" : ""}`}
        data-testid="sheet"
      >
        <div
          className="sheet-grab"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <div className="sheet-handle" aria-hidden="true" />
          {hideTitle ? null : action ? (
            <div className="sheet-head">
              {heading}
              {action}
            </div>
          ) : (
            heading
          )}
          {subtitle && <p className="sheet-sub">{subtitle}</p>}
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
