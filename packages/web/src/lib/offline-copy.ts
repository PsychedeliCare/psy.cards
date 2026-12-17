/**
 * Asks the service worker (src/sw.ts) to bring its offline copy of the site
 * up to date, in `locale`. Resolves to whether the copy is complete.
 */
export async function fillOfflineCopy(locale: string): Promise<boolean> {
  const { active } = await navigator.serviceWorker.ready;
  if (!active) return false;
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (event) => resolve(Boolean(event.data?.complete));
    // A worker from before this message existed, or one the browser stopped.
    setTimeout(() => resolve(false), 5 * 60_000);
    active.postMessage({ type: "psy:offline", locale }, [port2]);
  });
}
