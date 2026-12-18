/**
 * The cart button in a card's legal popover. Nothing can be bought here: the
 * sheet it opens says what stands between the visitor and a legal, tested
 * substance where they are: the law, the recorded street price and purity,
 * where to get a sample tested, and who campaigns to change the law.
 *
 * Built on demand from `/data/local/<cc>.json`, so cards stay small.
 */
import { getPageI18n } from "../i18n/client";
import type { LocalInfo, LocalPrice } from "../data/local-info";
import { formatMoney, formatPurity, mainStat, statRange } from "../lib/tools/market-format";
import { getCountry } from "./local-info";
import { countryName, formatLocale, h, localInfo, localeHref, ui } from "./tools/shared";

let initialised = false;

const CART_ICON =
  '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M239.71 74.14l-25.64 92.28A24.06 24.06 0 0 1 191 184H92.16A24.06 24.06 0 0 1 69 166.42L33.92 40H16a8 8 0 0 1 0-16h24a8 8 0 0 1 7.71 5.86L57.19 64H232a8 8 0 0 1 7.71 10.14ZM88 200a16 16 0 1 0 16 16 16 16 0 0 0-16-16Zm104 0a16 16 0 1 0 16 16 16 16 0 0 0-16-16Z"/></svg>';

function link(text: string, href: string): HTMLAnchorElement {
  return h("a", { href, target: "_blank", rel: "noreferrer noopener", text });
}

function row(term: string, ...content: Array<Node | null>): HTMLElement {
  return h("div", {}, h("dt", { text: term }), h("dd", {}, ...content));
}

function priceLine(item: LocalPrice, currency: string): HTMLElement | null {
  const main = mainStat(item.price);
  if (!main) return null;
  const locale = formatLocale();
  const range = statRange(item.price);
  const unit = ui(`cart.units.${item.unit}`, undefined, item.unit);
  const text = `${formatMoney(main.value, currency, locale)} ${ui("cart.per", { unit })}${
    range ? ` (${formatMoney(range.min, currency, locale)}–${formatMoney(range.max, currency, locale)})` : ""
  }`;
  return h(
    "p",
    {},
    text,
    " ",
    h("small", { text: `${ui(`cart.products.${item.productKey}`, undefined, item.product)} · ${ui(`cart.stats.${main.kind}`, undefined, main.kind)} · ${ui("cart.priceSource", { source: item.sourceTitle, year: item.year })}` }),
  );
}

function purityLine(item: LocalPrice): HTMLElement | null {
  const main = mainStat(item.purity);
  if (!main || !item.purity) return null;
  const locale = formatLocale();
  const range = statRange(item.purity);
  const text = `${formatPurity(main.value, item.purity.unit, locale)}${
    range ? ` (${formatPurity(range.min, item.purity.unit, locale)}–${formatPurity(range.max, item.purity.unit, locale)})` : ""
  }`;
  return h(
    "p",
    {},
    text,
    " ",
    h("small", { text: `${ui(`cart.products.${item.productKey}`, undefined, item.product)} · ${ui(`cart.stats.${main.kind}`, undefined, main.kind)} · ${ui("cart.priceSource", { source: item.sourceTitle, year: item.year })}` }),
  );
}

function build(dialog: HTMLDialogElement, key: string, name: string, info: LocalInfo | null, code: string | undefined): void {
  const country = code ? countryName(code) : undefined;
  const head = h(
    "header",
    { class: "psy-cart__head" },
    h("span", { class: "psy-cart__icon" }),
    h(
      "div",
      {},
      h("p", { class: "psy-cart__kicker", text: name }),
      h("h2", { id: "psy-cart-title", text: ui("cart.title") }),
      h("p", { class: "psy-sheet__mute", text: ui("cart.lead") }),
    ),
  );
  head.querySelector(".psy-cart__icon")!.innerHTML = CART_ICON;

  const close = h("button", { type: "button", class: "psy-sheet__btn psy-sheet__btn--quiet", text: ui("layout.close", undefined, "Close") });
  close.addEventListener("click", () => dialog.close());

  if (!code || !info || !country) {
    const choose = h("button", { type: "button", class: "psy-sheet__btn", text: ui("cart.chooseCountry") });
    choose.addEventListener("click", () => {
      // The picker sits outside the dialog, which would keep it inert.
      dialog.close();
      (document.getElementById("country-picker") as (HTMLElement & { showPopover?: () => void }) | null)?.showPopover?.();
    });
    dialog.replaceChildren(head, h("p", { text: ui("cart.noCountry") }), h("div", { class: "psy-sheet__actions" }, close, choose));
    return;
  }

  const legal = info.substances[key];
  const items = (info.market?.items ?? []).filter((item) => item.substance === key);
  const currency = info.market?.currency ?? "EUR";
  const prices = items.flatMap((item) => priceLine(item, currency) ?? []);
  const purities = items.flatMap((item) => purityLine(item) ?? []);
  const locale = (getPageI18n()?.locale ?? "en") as "en" | "fr" | "de" | "it";
  const checking = info.organisations.filter((org) => org.services.includes("drug-checking") && org.url).slice(0, 4);
  const reform = (info.advocacy ?? []).slice(0, 4);

  const rows = h(
    "dl",
    { class: "psy-cart__rows" },
    row(
      ui("cart.status", { country }),
      legal
        ? h(
            "p",
            {},
            h("strong", { text: ui(`card.legalStatus.${legal.status}`, undefined, legal.status) }),
            legal.note ? ` · ${legal.note}` : "",
          )
        : h("p", { class: "psy-sheet__mute", text: ui("cart.statusUnknown", { country }) }),
    ),
    row(ui("cart.price"), ...(prices.length ? prices.slice(0, 3) : [h("p", { class: "psy-sheet__mute", text: ui("cart.noPrice", { country }) })])),
    purities.length ? row(ui("cart.purity"), ...purities.slice(0, 3)) : null,
    row(
      ui("cart.checking"),
      checking.length
        ? h(
            "ul",
            {},
            ...checking.map((org) => h("li", {}, link(org.city && org.scope === "regional" ? `${org.name}, ${org.city}` : org.name, org.url!))),
          )
        : h("p", { class: "psy-sheet__mute", text: info.drugChecking ?? ui("cart.noChecking", { country }) }),
    ),
    row(
      ui("cart.reform"),
      reform.length
        ? h("ul", {}, ...reform.map((org) => h("li", { title: org.description[locale] ?? org.description.en ?? "" }, link(org.name, org.url))))
        : h("p", { class: "psy-sheet__mute", text: ui("cart.noReform", { country }) }),
    ),
  );

  const more = h("a", { class: "psy-sheet__btn", href: `${localeHref("/tools/market")}#${code.toLowerCase()}`, text: ui("cart.market") });
  dialog.replaceChildren(head, rows, h("div", { class: "psy-sheet__actions" }, close, more));
}

async function open(button: HTMLElement): Promise<void> {
  const card = button.closest<HTMLElement>("[data-substance-key]");
  const key = card?.dataset.substanceKey;
  if (!key) return;
  const name = button.dataset.cartName ?? key;
  const code = getCountry().code;
  const info = code ? await localInfo(code) : null;

  const dialog = h("dialog", { class: "psy-sheet psy-cart", "aria-labelledby": "psy-cart-title" });
  build(dialog, key, name, info, code);
  dialog.addEventListener("close", () => dialog.remove());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  document.body.append(dialog);
  dialog.showModal();
  if (matchMedia("(pointer: coarse)").matches) navigator.vibrate?.(6);
}

export function initMarketCart(): void {
  if (initialised) return;
  initialised = true;
  document.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-market-cart]") : null;
    if (button) void open(button);
  });
}
