import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { CoverItem } from "../types";
import { cardStyle } from "../lib/coverflow";

export interface CoverFlowHandle {
  scrollTo: (index: number) => void;
}

/** Horizontally swipeable covers (album covers, or portrait movie posters); the center one is current. */
export const CoverFlow = forwardRef<
  CoverFlowHandle,
  {
    albums: CoverItem[];
    onIndex: (i: number) => void;
    onOpen: (i: number) => void;
    initialIndex?: number;
    posters?: boolean;
  }
>(function CoverFlow({ albums, onIndex, onOpen, initialIndex = 0, posters }, handle) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(initialIndex);

  const slideWidth = () => (ref.current?.firstElementChild as HTMLElement | null)?.offsetWidth || 1;
  const go = (i: number) => ref.current?.scrollTo?.({ left: i * slideWidth(), behavior: "smooth" });
  useImperativeHandle(handle, () => ({ scrollTo: go }));

  // Start on `initialIndex` (no animation), so there are covers on both sides from the first frame.
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollLeft = initialIndex * slideWidth();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on mount
  }, []);

  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    const p = el.scrollLeft / slideWidth();
    setPos(p);
    onIndex(Math.max(0, Math.min(albums.length - 1, Math.round(p))));
  };

  return (
    <div className={posters ? "coverflow cf-posters" : "coverflow"} ref={ref} onScroll={onScroll} role="list">
      {albums.map((a, i) => {
        const c = cardStyle(i - pos);
        return (
          <div className="cf-slide" key={a.id} role="listitem">
            <button
              className="cf-card"
              aria-label={a.title}
              style={
                {
                  transform: `translateX(${c.shift * 100}%) perspective(900px) scale(${c.scale}) rotateY(${c.rotate}deg)`,
                  zIndex: c.z,
                  visibility: c.hidden ? "hidden" : undefined,
                } as CSSProperties
              }
              onClick={() => (Math.round(pos) === i ? onOpen(i) : go(i))}
            >
              {a.artwork ? (
                <img src={a.artwork.replace("600x600", "400x400")} alt="" loading={i < 8 ? "eager" : "lazy"} />
              ) : (
                <span className="cf-text">{a.title}</span>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
});
