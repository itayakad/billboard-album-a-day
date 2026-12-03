import { useEffect, useState } from "react";
import type { Album, Rating } from "../types";
import { RatingStars } from "./RatingStars";

interface Props {
  album: Album;
  total: number;
  rating?: Rating;
  skipped?: boolean;
  onRate: (stars: number, review: string) => void;
  onSkip?: () => void;
}

export function AlbumDetail({ album, total, rating, skipped, onRate, onSkip }: Props) {
  const [review, setReview] = useState(rating?.review ?? "");
  useEffect(() => setReview(rating?.review ?? ""), [album.id, rating?.review]);

  return (
    <article className="album">
      {album.artwork ? (
        <img className="cover" src={album.artwork} alt={`${album.title} cover`} />
      ) : (
        <div className="cover placeholder">{album.title}</div>
      )}
      <div className="info">
        <h2>{album.title}</h2>
        <p className="artist">{album.performer}</p>
        <p className="meta">
          {album.releaseYear}
          {album.genre ? ` · ${album.genre}` : ""}
        </p>
        <dl className="stats">
          <div><dt>Model rank</dt><dd>#{album.rank} / {total}</dd></div>
          <div><dt>Peak</dt><dd>#{album.peak}</dd></div>
          <div><dt>Weeks charted</dt><dd>{album.weeks_charted}</dd></div>
          <div><dt>Weeks top 100</dt><dd>{album.weeks_top100}</dd></div>
        </dl>
        <div className="links">
          {album.appleUrl && <a href={album.appleUrl} target="_blank" rel="noreferrer">Apple Music</a>}
          <a href={album.spotifySearchUrl} target="_blank" rel="noreferrer">Spotify</a>
          <a href={album.youtubeSearchUrl} target="_blank" rel="noreferrer">YouTube Music</a>
        </div>
        <div className="rate">
          <RatingStars value={rating?.stars ?? 0} onChange={(s) => onRate(s, review)} />
          <textarea
            placeholder="Notes (optional)"
            value={review}
            onChange={(e) => setReview(e.target.value)}
            onBlur={() => rating && review !== (rating.review ?? "") && onRate(rating.stars, review)}
            rows={3}
          />
          {skipped && !rating && <p className="muted">Skipped. You can still rate it.</p>}
          {onSkip && !rating && !skipped && (
            <button className="secondary" onClick={onSkip}>Skip this one</button>
          )}
        </div>
      </div>
    </article>
  );
}
