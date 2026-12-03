import { useEffect, useState } from "react";
import { PROVIDERS, type Album, type DayEntry, type Provider } from "../types";
import { HeatSlider } from "./HeatSlider";
import { ProviderLogo } from "./ProviderLogo";

interface Props {
  album: Album;
  entry?: DayEntry;
  provider?: Provider;
  onRate: (heat: number, review: string) => void;
}

const ctx = document.createElement("canvas").getContext("2d")!;

function textWidth(el: HTMLInputElement, text: string): number {
  const cs = getComputedStyle(el);
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  return ctx.measureText(text).width;
}

function available(el: HTMLInputElement): number {
  const cs = getComputedStyle(el);
  return el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
}

const fitsOneLine = (el: HTMLInputElement, text: string) => textWidth(el, text) <= available(el);

function trimToFit(el: HTMLInputElement, text: string): string {
  let lo = 0, hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fitsOneLine(el, text.slice(0, mid))) lo = mid; else hi = mid - 1;
  }
  return text.slice(0, lo);
}

export function AlbumDetail({ album, entry, provider, onRate }: Props) {
  const [review, setReview] = useState(entry?.review ?? "");
  useEffect(() => setReview(entry?.review ?? ""), [album.id, entry?.review]);

  return (
    <article className="album">
      <a
        className="cover-link"
        href={PROVIDERS[provider ?? "spotify"].url(album)}
        target="_blank"
        rel="noreferrer"
        title={`Listen on ${PROVIDERS[provider ?? "spotify"].label}`}
      >
        {album.artwork ? (
          <img className="cover" src={album.artwork} alt={`${album.title} cover`} />
        ) : (
          <div className="cover placeholder">
            <span>{album.title}</span>
          </div>
        )}
        <span className="cover-badge"><ProviderLogo provider={provider ?? "spotify"} /></span>
      </a>
      <div className="info">
        <h2>{album.title}</h2>
        <p className="artist">{album.performer}, {album.releaseYear}</p>
        <dl className="stats">
          <div><dt>All-Time Rank</dt><dd>#{album.rank}</dd></div>
          <div><dt>Peak</dt><dd>#{album.peak}</dd></div>
          <div><dt>Weeks Charted</dt><dd>{album.weeks_charted}</dd></div>
          <div><dt>Weeks Top 100</dt><dd>{album.weeks_top100}</dd></div>
        </dl>
        <div className="rate">
          <HeatSlider value={entry?.heat} onChange={(h) => onRate(h, review)} />
          <input
            type="text"
            className="note"
            placeholder="Quick Thoughts (No one wants to read an essay!)"
            value={review}
            enterKeyHint="done"
            onChange={(e) => {
              const next = e.target.value.replace(/\s+/g, " ");
              // Only accept the edit if it still fits on one line (width depends on the letters used).
              if (next.length <= review.length || fitsOneLine(e.target, next)) setReview(next);
              else setReview(trimToFit(e.target, next)); // e.g. a long paste: keep what fits
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            onBlur={() => entry?.heat !== undefined && review !== (entry.review ?? "") && onRate(entry.heat, review)}
          />
        </div>
      </div>
    </article>
  );
}
