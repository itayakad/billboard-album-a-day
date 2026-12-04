import { PROVIDERS, type Album, type DayEntry, type Provider } from "../types";
import { HeatSlider } from "./HeatSlider";
import { InfoPanels } from "./InfoPanels";
import { ProviderLogo } from "./ProviderLogo";

interface Props {
  album: Album;
  entry?: DayEntry;
  provider?: Provider;
  blurb?: string | null;
  source?: string | null;
  /** Second panel text when there's no blurb. */
  blurbPlaceholder?: string;
  /** Omit to show the album without the heat slider (it can't be rated here). */
  onRate?: (heat: number, review: string) => void;
  /** Shown in place of the slider when onRate is omitted. */
  rateNote?: string;
}

export function AlbumDetail({ album, entry, provider, blurb, source, blurbPlaceholder, onRate, rateNote }: Props) {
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
        <span className="cover-badge">
          <ProviderLogo provider={provider ?? "spotify"} />
        </span>
      </a>
      <div className="info">
        <h2>{album.title}</h2>
        <p className="artist">
          {album.performer}, {album.releaseYear}
        </p>
        <div className="rate">
          {onRate ? (
            <HeatSlider value={entry?.heat} onChange={(h) => onRate(h, entry?.review ?? "")} />
          ) : (
            <p className="rate-note">{rateNote}</p>
          )}
        </div>
        <InfoPanels album={album} blurb={blurb} source={source} blurbPlaceholder={blurbPlaceholder} />
      </div>
    </article>
  );
}
