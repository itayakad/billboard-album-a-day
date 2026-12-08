import { useEffect, type CSSProperties, type ReactNode } from "react";

/** Bottom sheet with a scrim; closes on scrim tap or Escape. */
export function Sheet({
  title,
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
  /** Shown at the right end of the title row (e.g. a toggle). */
  action?: ReactNode;
  /** Shown right after the title (e.g. the streak on the calendar). */
  titleExtra?: ReactNode;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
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
      <div className="sheet-scrim" onClick={onClose} />
      <div className="sheet">
        <div className="sheet-handle" aria-hidden="true" />
        {action ? (
          <div className="sheet-head">
            {heading}
            {action}
          </div>
        ) : (
          heading
        )}
        {subtitle && <p className="sheet-sub">{subtitle}</p>}
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
