/**
 * Every page carries the id of the build it belongs to, and /version.json,
 * which no cache or service worker ever answers, the id of the deployed one.
 */
const RELOADED_FOR_KEY = "psy-reloaded-for";

async function deployedBuild(): Promise<string | null> {
  try {
    const response = await fetch("/version.json", { cache: "no-store" });
    return response.ok ? ((await response.json()) as { build: string }).build : null;
  } catch {
    return null;
  }
}

/**
 * Reloads a page that is older than the deployed site, once per deploy.
 * Resolves to true if it is still older after that: a very slow connection,
 * or something in this browser that a reload doesn't fix.
 */
export async function reloadIfOutdated(registration: ServiceWorkerRegistration): Promise<boolean> {
  const build = document.querySelector<HTMLMetaElement>('meta[name="psy-build"]')?.content;
  const deployed = await deployedBuild();
  if (!build || !deployed || build === deployed) return false;

  registration.update().catch(() => {});
  if (sessionStorage.getItem(RELOADED_FOR_KEY) === deployed) return true;
  sessionStorage.setItem(RELOADED_FOR_KEY, deployed);
  window.location.reload();
  return false;
}

/** Removes the service worker and all caches, then returns to this page. */
export function resetClient(): void {
  const here = window.location.pathname + window.location.search + window.location.hash;
  window.location.replace(`/cache/reset?to=${encodeURIComponent(here)}`);
}
