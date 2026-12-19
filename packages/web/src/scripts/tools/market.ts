/**
 * Market tool: shows the section of one country. Uses <SubstanceCombobox>
 * so visitors can search countries directly. Safe to mount/unmount in modal.
 */
import { getCountry } from "../local-info";
import { initSubstanceComboboxes, setSubstanceComboboxValue } from "../substance-combobox";

const mounted = new WeakMap<HTMLElement, () => void>();

export function initMarket(container: ParentNode = document): () => void {
  const root = container.querySelector<HTMLElement>("[data-market]");
  const select = root?.querySelector<HTMLElement>("[data-market-select]");
  if (!root || !select) return () => {};
  const existing = mounted.get(root);
  if (existing) return existing;

  const ac = new AbortController();
  const { signal } = ac;
  initSubstanceComboboxes(root);

  const sections = [...root.querySelectorAll<HTMLElement>("[data-market-country]")];
  const codes = new Set(sections.map((section) => section.dataset.marketCountry));
  const firstCode = sections[0]?.dataset.marketCountry ?? "";
  const none = root.querySelector<HTMLElement>("[data-market-none]");
  const live = root.querySelector<HTMLElement>("[data-market-live]");

  const show = (code: string, own: boolean) => {
    sections.forEach((section) => {
      section.hidden = section.dataset.marketCountry !== code;
      if (!section.hidden) {
        const filter = section.querySelector<HTMLInputElement>("[data-market-filter]");
        if (filter) filter.value = "";
        section.querySelectorAll<HTMLElement>("[data-market-row]").forEach((row) => (row.hidden = false));
        if (live) live.textContent = section.dataset.countryLabel ?? code;
      }
    });
    setSubstanceComboboxValue(select, code, false);
    if (none) none.hidden = own;
  };

  const hashCode = () => location.hash.replace(/^#(?:country-)?/i, "").toUpperCase();

  const pick = () => {
    const fromHash = hashCode();
    if (codes.has(fromHash)) return show(fromHash, true);
    const mine = getCountry().code;
    if (mine && codes.has(mine)) return show(mine, true);
    show(firstCode, !mine);
  };

  root.addEventListener(
    "input",
    (event) => {
      const input =
        event.target instanceof HTMLInputElement && event.target.matches("[data-market-filter]")
          ? event.target
          : null;
      if (!input) return;
      const section = input.closest<HTMLElement>("[data-market-country]");
      const query = input.value.trim().toLowerCase();
      section?.querySelectorAll<HTMLElement>("[data-market-row]").forEach((row) => {
        row.hidden = Boolean(query) && !(row.dataset.search ?? "").includes(query);
      });
    },
    { signal },
  );

  select.addEventListener(
    "psy:combobox-change",
    (event) => {
      const code = (event as CustomEvent<{ value: string }>).detail?.value ?? "";
      if (!code || !codes.has(code)) return;
      if (!root.closest("[data-tool-modal-dialog]")) {
        history.replaceState(null, "", `#${code.toLowerCase()}`);
      }
      show(code, true);
    },
    { signal },
  );
  window.addEventListener("hashchange", pick, { signal });
  document.addEventListener(
    "psy:country-change",
    () => {
      if (!location.hash) pick();
    },
    { signal },
  );
  pick();

  const cleanup = () => {
    ac.abort();
    mounted.delete(root);
  };
  mounted.set(root, cleanup);
  return cleanup;
}
