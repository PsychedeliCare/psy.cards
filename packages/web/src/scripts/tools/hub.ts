/**
 * Tools hub: cards that lean towards the pointer, and the logos of the
 * harm reduction services in the visitor's country.
 */
import { getCountry } from "../local-info";
import { countryName, h, localInfo, reducedMotion } from "./shared";

const MAX_TILT_DEG = 7;
const MAX_LOGOS = 10;

let initialised = false;
let orgsGeneration = 0;

function initTilt(): void {
  if (reducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  document.querySelectorAll<HTMLElement>(".tl-tool").forEach((card) => {
    let frame = 0;
    let lastX = 0;
    let lastY = 0;

    const apply = () => {
      frame = 0;
      const box = card.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const px = (lastX - box.left) / box.width;
      const py = (lastY - box.top) / box.height;
      const x = px - 0.5;
      const y = py - 0.5;
      card.dataset.tilting = "";
      card.style.setProperty("--tl-ry", `${(x * MAX_TILT_DEG * 2).toFixed(2)}deg`);
      card.style.setProperty("--tl-rx", `${(-y * MAX_TILT_DEG * 2).toFixed(2)}deg`);
      card.style.setProperty("--tl-sx", `${(px * 100).toFixed(1)}%`);
      card.style.setProperty("--tl-sy", `${(py * 100).toFixed(1)}%`);
    };

    const reset = () => {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      delete card.dataset.tilting;
      card.style.removeProperty("--tl-ry");
      card.style.removeProperty("--tl-rx");
      card.style.removeProperty("--tl-sx");
      card.style.removeProperty("--tl-sy");
    };

    card.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      lastX = event.clientX;
      lastY = event.clientY;
      frame ||= requestAnimationFrame(apply);
    });
    card.addEventListener("pointerleave", reset);
    card.addEventListener("pointercancel", reset);
  });
}

async function renderOrganisations(): Promise<void> {
  const section = document.querySelector<HTMLElement>("[data-tools-orgs]");
  const list = section?.querySelector<HTMLElement>("[data-tools-orgs-list]");
  const heading = section?.querySelector<HTMLElement>("[data-tools-orgs-heading]");
  if (!section || !list) return;
  const gen = ++orgsGeneration;
  const code = getCountry().code;
  const info = await localInfo(code);
  if (gen !== orgsGeneration) return;
  const withLogo = (info?.organisations ?? []).filter((org) => org.logo && org.url).slice(0, MAX_LOGOS);
  if (heading) {
    heading.textContent =
      code && info
        ? (heading.dataset.template ?? "{country}").replace("{country}", countryName(code, info.name))
        : (heading.dataset.fallback ?? "");
  }
  list.replaceChildren(
    ...withLogo.map((org) =>
      h(
        "li",
        {},
        h(
          "a",
          { href: org.url ?? "", target: "_blank", rel: "noreferrer noopener" },
          h("img", {
            src: org.logo!.src,
            alt: org.name,
            width: org.logo!.width,
            height: org.logo!.height,
            loading: "lazy",
            decoding: "async",
            "data-tone": org.logo!.tone,
          }),
        ),
      ),
    ),
  );
  section.hidden = withLogo.length === 0;
}

export function initToolsHub(): void {
  if (initialised) return;
  initialised = true;
  initTilt();
  void renderOrganisations();
  document.addEventListener("psy:country-change", () => void renderOrganisations());
}
