import { PROVIDERS, type Album, type Provider } from "../types";
import { HeatSlider } from "./HeatSlider";
import { InfoPanels } from "./InfoPanels";
import { ProviderLogo } from "./ProviderLogo";

interface Props {
  album: Album;
  /** The user's rating of this album, if any. */
  entry?: { heat?: number; review?: string };
  provider?: Provider;
  blurb?: string | null;
  source?: string | null;
  /** Second panel text when there's no blurb. */
  blurbPlaceholder?: string;
  onRate: (heat: number, review: string) => void;
}

export function AlbumDetail({ album, entry, provider, blurb, source, blurbPlaceholder, onRate }: Props) {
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
          <HeatSlider value={entry?.heat} onChange={(h) => onRate(h, entry?.review ?? "")} />
        </div>
        <InfoPanels album={album} blurb={blurb} source={source} blurbPlaceholder={blurbPlaceholder} />
      </div>
    </article>
  );
}
