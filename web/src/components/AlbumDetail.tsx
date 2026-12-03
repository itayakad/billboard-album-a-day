import { useEffect, useState } from "react";
import { PROVIDERS, type Album, type DayEntry, type Provider } from "../types";
import { RatingStars } from "./RatingStars";
import { ProviderLogo } from "./ProviderLogo";

interface Props {
  album: Album;
  entry?: DayEntry;
  provider?: Provider;
  onRate: (stars: number, review: string) => void;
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
        <div className="links">
          <a href={album.spotifySearchUrl} target="_blank" rel="noreferrer">Spotify</a>
          <a href={album.appleUrl} target="_blank" rel="noreferrer">Apple Music</a>
        </div>
        <div className="rate">
          <p className="muted small">{entry?.stars ? "Your rating" : "Listened? Rate it:"}</p>
          <RatingStars value={entry?.stars ?? 0} onChange={(s) => onRate(s, review)} />
          <textarea
            placeholder="Notes (optional)"
            value={review}
            onChange={(e) => setReview(e.target.value)}
            onBlur={() => entry?.stars && review !== (entry.review ?? "") && onRate(entry.stars, review)}
            rows={3}
          />
        </div>
      </div>
    </article>
  );
}
