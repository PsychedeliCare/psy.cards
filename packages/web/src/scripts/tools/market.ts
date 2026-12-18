/**
 * Market page: shows the section of one country. The choice follows the
 * address (#ch), then the country picked for the cards, then the first.
 */
import { getCountry } from "../local-info";

let initialised = false;

export function initMarket(): void {
  if (initialised) return;
  const root = document.querySelector<HTMLElement>("[data-market]");
  const select = root?.querySelector<HTMLSelectElement>("[data-market-select]");
  if (!root || !select) return;
  initialised = true;

  const sections = [...root.querySelectorAll<HTMLElement>("[data-market-country]")];
  const codes = new Set(sections.map((section) => section.dataset.marketCountry));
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
    select.value = code;
    if (none) none.hidden = own;
  };

  const hashCode = () => location.hash.replace(/^#(?:country-)?/i, "").toUpperCase();

  const pick = () => {
    const fromHash = hashCode();
    if (codes.has(fromHash)) return show(fromHash, true);
    const mine = getCountry().code;
    if (mine && codes.has(mine)) return show(mine, true);
    // No figures for the visitor's country: say so and show the first one.
    show(select.options[0]?.value ?? "", !mine);
  };

  root.addEventListener("input", (event) => {
    const input = event.target instanceof HTMLInputElement && event.target.matches("[data-market-filter]") ? event.target : null;
    if (!input) return;
    const section = input.closest<HTMLElement>("[data-market-country]");
    const query = input.value.trim().toLowerCase();
    section?.querySelectorAll<HTMLElement>("[data-market-row]").forEach((row) => {
      row.hidden = Boolean(query) && !(row.dataset.search ?? "").includes(query);
    });
  });

  select.addEventListener("change", () => {
    history.replaceState(null, "", `#${select.value.toLowerCase()}`);
    show(select.value, true);
  });
  window.addEventListener("hashchange", pick);
  document.addEventListener("psy:country-change", () => {
    if (!location.hash) pick();
  });
  pick();
}
