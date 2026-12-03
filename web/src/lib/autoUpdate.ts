declare const __BUILD_ID__: string;

/** When the app opens or returns to the foreground, check for a newer deploy and reload into it. */
export function startAutoUpdate(buildId: string = __BUILD_ID__) {
  if (buildId === "dev") return;
  let checking = false;
  const check = async () => {
    if (checking || document.visibilityState !== "visible") return;
    checking = true;
    try {
      const r = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
      const { build } = await r.json();
      if (build && build !== buildId) {
        await fetch("./", { cache: "reload" }); // refresh the cached page before reloading
        location.reload();
      }
    } catch {
      /* offline: try again next time */
    } finally {
      checking = false;
    }
  };
  check();
  document.addEventListener("visibilitychange", check);
  addEventListener("focus", check);
}
