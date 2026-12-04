declare const __BUILD_ID__: string;

/**
 * URL for a data file in public/, versioned by build. GitHub Pages lets browsers cache files for 10 minutes,
 * so without this a phone that auto-updated to a new deploy could keep showing the previous albums.json.
 */
export const dataUrl = (file: string, build: string = __BUILD_ID__) => `./${file}?v=${build}`;
