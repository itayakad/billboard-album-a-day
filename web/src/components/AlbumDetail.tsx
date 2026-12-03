import { useEffect, useState } from "react";
import type { Album, DayEntry } from "../types";
import { RatingStars } from "./RatingStars";

interface Props {
  album: Album;
  entry?: DayEntry;
  onRate: (stars: number, review: string) => void;
}

export function AlbumDetail({ album, entry, onRate }: Props) {
  const [review, setReview] = useState(entry?.review ?? "");
  useEffect(() => setReview(entry?.review ?? ""), [album.id, entry?.review]);

  return (
    <article className="album">
      {album.artwork ? (
        <img className="cover" src={album.artwork} alt={`${album.title} cover`} />
      ) : (
        <div className="cover placeholder">
          <span>{album.title}</span>
        </div>
      )}
      <div className="info">
        <h2>{album.title}</h2>
        <p className="artist">{album.performer}</p>
        <p className="meta">
          {album.releaseYear}
          {album.genre ? ` · ${album.genre}` : ""}
        </p>
        <dl className="stats">
          <div><dt>Billboard peak</dt><dd>#{album.peak}</dd></div>
          <div><dt>Weeks on chart</dt><dd>{album.weeks_charted}</dd></div>
        </dl>
        <div className="links">
          {album.appleUrl && <a href={album.appleUrl} target="_blank" rel="noreferrer">Apple Music</a>}
          <a href={album.spotifySearchUrl} target="_blank" rel="noreferrer">Spotify</a>
          <a href={album.youtubeSearchUrl} target="_blank" rel="noreferrer">YouTube Music</a>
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
