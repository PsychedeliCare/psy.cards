/**
 * Tools hub: cards that lean towards the pointer, and the logos of the
 * harm reduction services in the visitor's country.
 */
import { getCountry } from "../local-info";
import { h, localInfo, reducedMotion } from "./shared";

const MAX_TILT_DEG = 7;
const MAX_LOGOS = 10;

let initialised = false;

function initTilt(): void {
  if (reducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  document.querySelectorAll<HTMLElement>(".tl-tool").forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      const box = card.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      card.style.setProperty("--tl-ry", `${(x * MAX_TILT_DEG * 2).toFixed(2)}deg`);
      card.style.setProperty("--tl-rx", `${(-y * MAX_TILT_DEG * 2).toFixed(2)}deg`);
    });
    card.addEventListener("pointerleave", () => {
      card.style.removeProperty("--tl-ry");
      card.style.removeProperty("--tl-rx");
    });
  });
}

async function renderOrganisations(): Promise<void> {
  const section = document.querySelector<HTMLElement>("[data-tools-orgs]");
  const list = section?.querySelector<HTMLElement>("[data-tools-orgs-list]");
  if (!section || !list) return;
  const info = await localInfo(getCountry().code);
  const withLogo = (info?.organisations ?? []).filter((org) => org.logo && org.url).slice(0, MAX_LOGOS);
  list.replaceChildren(
    ...withLogo.map((org) =>
      h(
        "li",
        {},
        h(
          "a",
          { href: org.url ?? "", target: "_blank", rel: "noreferrer noopener", title: org.name },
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
