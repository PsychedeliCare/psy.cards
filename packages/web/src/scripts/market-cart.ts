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
import { displayStat, formatMoney, formatMoneyRange, formatPurity, statRange } from "../lib/tools/market-format";
import { getCountry } from "./local-info";
import { countryName, formatLocale, h, localInfo, localeHref, ui } from "./tools/shared";

let initialised = false;
let opening = false;

const CART_ICON =
  '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M239.71 74.14l-25.64 92.28A24.06 24.06 0 0 1 191 184H92.16A24.06 24.06 0 0 1 69 166.42L33.92 40H16a8 8 0 0 1 0-16h24a8 8 0 0 1 7.71 5.86L57.19 64H232a8 8 0 0 1 7.71 10.14ZM88 200a16 16 0 1 0 16 16 16 16 0 0 0-16-16Zm104 0a16 16 0 1 0 16 16 16 16 0 0 0-16-16Z"/></svg>';
const CLOSE_ICON =
  '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208.49 191.51a12 12 0 0 1-17 17L128 145l-63.51 63.49a12 12 0 0 1-17-17L111 128 47.51 64.49a12 12 0 0 1 17-17L128 111l63.51-63.52a12 12 0 0 1 17 17L145 128Z"/></svg>';

function link(text: string, href: string): HTMLAnchorElement {
  return h("a", { href, target: "_blank", rel: "noreferrer noopener", text });
}

function row(term: string, ...content: Array<Node | null>): HTMLElement {
  return h("div", {}, h("dt", { text: term }), h("dd", {}, ...content));
}

function priceLine(item: LocalPrice, currency: string): HTMLElement | null {
  const stat = displayStat(item.price);
  if (!stat) return null;
  const locale = formatLocale();
  const unit = ui(`cart.units.${item.unit}`, undefined, item.unit);
  let text = "";
  let statLabel = "";
  if (stat.mode === "point") {
    const range = statRange(item.price);
    text = `${formatMoney(stat.value, currency, locale)} ${ui("cart.per", { unit })}${
      range ? ` (${formatMoneyRange(range.min, range.max, currency, locale)})` : ""
    }`;
    statLabel = ui(`cart.stats.${stat.kind}`, undefined, stat.kind);
  } else if (stat.mode === "range") {
    text = `${formatMoneyRange(stat.min, stat.max, currency, locale)} ${ui("cart.per", { unit })}`;
    statLabel = ui("cart.stats.range", undefined, "range");
  } else {
    text = `≤ ${formatMoney(stat.max, currency, locale)} ${ui("cart.per", { unit })}`;
    statLabel = ui("cart.stats.max", undefined, "max");
  }
  return h(
    "p",
    {},
    text,
    " ",
    h("small", {
      text: `${ui(`cart.products.${item.productKey}`, undefined, item.product)} · ${statLabel} · ${ui("cart.priceSource", { source: item.sourceTitle, year: item.year })}`,
    }),
  );
}

function purityLine(item: LocalPrice): HTMLElement | null {
  const stat = displayStat(item.purity);
  if (!stat || !item.purity) return null;
  const locale = formatLocale();
  let text = "";
  let statLabel = "";
  if (stat.mode === "point") {
    const range = statRange(item.purity);
    text = `${formatPurity(stat.value, item.purity.unit, locale)}${
      range ? ` (${formatPurity(range.min, item.purity.unit, locale)}–${formatPurity(range.max, item.purity.unit, locale)})` : ""
    }`;
    statLabel = ui(`cart.stats.${stat.kind}`, undefined, stat.kind);
  } else if (stat.mode === "range") {
    text = `${formatPurity(stat.min, item.purity.unit, locale)}–${formatPurity(stat.max, item.purity.unit, locale)}`;
    statLabel = ui("cart.stats.range", undefined, "range");
  } else {
    text = `≤ ${formatPurity(stat.max, item.purity.unit, locale)}`;
    statLabel = ui("cart.stats.max", undefined, "max");
  }
  return h(
    "p",
    {},
    text,
    " ",
    h("small", {
      text: `${ui(`cart.products.${item.productKey}`, undefined, item.product)} · ${statLabel} · ${ui("cart.priceSource", { source: item.sourceTitle, year: item.year })}`,
    }),
  );
}

function build(
  dialog: HTMLDialogElement,
  trigger: HTMLElement,
  key: string,
  name: string,
  info: LocalInfo | null,
  code: string | undefined,
): void {
  const country = code ? countryName(code, info?.name) : undefined;
  const legal = info?.substances[key];
  const isLegalSubstance = legal?.status === "legal";
  const closeIcon = h("button", {
    type: "button",
    class: "psy-cart__close",
    "aria-label": ui("layout.close", undefined, "Close"),
  });
  closeIcon.innerHTML = CLOSE_ICON;
  closeIcon.addEventListener("click", () => dialog.close());

  const icon = h("span", { class: "psy-cart__icon", "aria-hidden": "true" });
  icon.innerHTML = CART_ICON;

  const head = h(
    "header",
    { class: "psy-cart__head" },
    icon,
    h(
      "div",
      {},
      h("p", { class: "psy-cart__kicker", text: name }),
      h("h2", { id: "psy-cart-title", text: ui(isLegalSubstance ? "cart.titleLegal" : "cart.title") }),
      h("p", { class: "psy-sheet__mute", text: ui(isLegalSubstance ? "cart.leadLegal" : "cart.lead") }),
    ),
    closeIcon,
  );

  const close = h("button", { type: "button", class: "psy-sheet__btn psy-sheet__btn--quiet", text: ui("layout.close", undefined, "Close") });
  close.addEventListener("click", () => dialog.close());

  const flagText = code ? [...code.toUpperCase()].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join("") : "🌍";
  const pickCountry = () => {
    const picker = document.getElementById("country-picker") as (HTMLElement & { showPopover?: () => void }) | null;
    if (!picker?.showPopover) return;
    let reopened = false;
    const reopen = () => {
      if (reopened) return;
      reopened = true;
      document.removeEventListener("psy:country-change", reopen);
      picker.removeEventListener("toggle", onToggle);
      void open(trigger);
    };
    const onToggle = (ev: Event) => {
      if ((ev as ToggleEvent).newState === "closed") reopen();
    };
    document.addEventListener("psy:country-change", reopen, { once: true });
    picker.addEventListener("toggle", onToggle);
    dialog.close();
    picker.showPopover();
  };

  if (!code || !info || !country) {
    const choose = h("button", { type: "button", class: "psy-sheet__btn", text: ui("cart.chooseCountry") });
    choose.addEventListener("click", pickCountry);
    dialog.replaceChildren(head, h("p", { text: ui("cart.noCountry") }), h("div", { class: "psy-sheet__actions" }, close, choose));
    return;
  }

  const items = (info.market?.items ?? []).filter((item) => item.substance === key);
  const currency = info.market?.currency ?? "EUR";
  const prices = items.flatMap((item) => priceLine(item, currency) ?? []);
  const purities = items.flatMap((item) => purityLine(item) ?? []);
  const locale = (getPageI18n()?.locale ?? "en") as "en" | "fr" | "de" | "it";
  const checking = info.organisations.filter((org) => org.services.includes("drug-checking") && org.url).slice(0, 4);
  const reform = (info.advocacy ?? []).slice(0, 4);
  const marketHref = `${localeHref("/tools/market")}#${code.toLowerCase()}`;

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
    row(
      ui("cart.price"),
      ...(prices.length ? prices.slice(0, 3) : [h("p", { class: "psy-sheet__mute", text: ui("cart.noPrice", { country }) })]),
      prices.length > 3 ? h("a", { href: marketHref, text: ui("cart.moreRows", { count: prices.length - 3 }) }) : null,
    ),
    purities.length
      ? row(
          ui("cart.purity"),
          ...purities.slice(0, 3),
          purities.length > 3 ? h("a", { href: marketHref, text: ui("cart.moreRows", { count: purities.length - 3 }) }) : null,
        )
      : null,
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
        ? h(
            "ul",
            {},
            ...reform.map((org) =>
              h(
                "li",
                {},
                link(org.name, org.url),
                org.description[locale] ?? org.description.en
                  ? h("small", { text: org.description[locale] ?? org.description.en })
                  : null,
              ),
            ),
          )
        : h("p", { class: "psy-sheet__mute", text: ui("cart.noReform", { country }) }),
    ),
  );

  const countryBtn = h(
    "button",
    { type: "button", class: "psy-sheet__btn psy-sheet__btn--quiet", "aria-label": `${ui("country.title")}: ${country}` },
    h("span", { "aria-hidden": "true", text: `${flagText} ` }),
    h("span", { text: country }),
  );
  countryBtn.addEventListener("click", pickCountry);
  const more = h("a", { class: "psy-sheet__btn", href: marketHref, text: ui("cart.market") });
  dialog.replaceChildren(head, rows, h("div", { class: "psy-sheet__actions" }, countryBtn, close, more));
}

async function open(button: HTMLElement): Promise<void> {
  if (opening) return;
  const card = button.closest<HTMLElement>("[data-substance-key]");
  const key = card?.dataset.substanceKey;
  if (!key) return;
  opening = true;
  try {
    const name = button.dataset.cartName ?? key;
    const code = getCountry().code;
    const info = code ? await localInfo(code) : null;

    document.querySelectorAll("dialog.psy-cart").forEach((existing) => existing.remove());
    const dialog = h("dialog", { class: "psy-sheet psy-cart", "aria-labelledby": "psy-cart-title" });
    build(dialog, button, key, name, info, code);

    const onCountry = () => {
      const nextCode = getCountry().code;
      void (nextCode ? localInfo(nextCode) : Promise.resolve(null)).then((nextInfo) => {
        if (dialog.isConnected) build(dialog, button, key, name, nextInfo, nextCode);
      });
    };
    document.addEventListener("psy:country-change", onCountry);
    dialog.addEventListener("close", () => {
      document.removeEventListener("psy:country-change", onCountry);
      dialog.remove();
      if (button.isConnected) button.focus();
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    document.body.append(dialog);
    dialog.showModal();
    if (matchMedia("(pointer: coarse)").matches) navigator.vibrate?.(6);
  } finally {
    opening = false;
  }
}

export function initMarketCart(): void {
  if (initialised) return;
  initialised = true;
  document.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-market-cart]") : null;
    if (button) void open(button);
  });
}
