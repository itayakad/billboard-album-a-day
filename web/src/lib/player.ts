/**
 * One shared audio element for the snippet game's clip, so the full clip can keep playing in the result
 * sheet after the game screen is gone. iOS only plays audio started from a tap, so the final guess starts it.
 */
let el: HTMLAudioElement | null = null;

export function audioFor(url: string): HTMLAudioElement {
  if (!el) el = new Audio(url);
  else if (el.src !== url) el.src = url;
  return el;
}

export const currentAudio = () => el;

export function stopAudio() {
  el?.pause();
}

/** For tests. */
export function resetAudio() {
  el?.pause();
  el = null;
}
