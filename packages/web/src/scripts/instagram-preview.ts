/**
 * /preview/instagram: a feed, one profile per language with a grid, and posts
 * to swipe through. See src/pages/preview/instagram.
 */
import de from "../../../../packages/shared/i18n/instagram-preview/de.json";
import en from "../../../../packages/shared/i18n/instagram-preview/en.json";
import fr from "../../../../packages/shared/i18n/instagram-preview/fr.json";
import it from "../../../../packages/shared/i18n/instagram-preview/it.json";
import es from "../../../../packages/shared/i18n/instagram-preview/es.json";
import pt from "../../../../packages/shared/i18n/instagram-preview/pt.json";
import pl from "../../../../packages/shared/i18n/instagram-preview/pl.json";
import ga from "../../../../packages/shared/i18n/instagram-preview/ga.json";
import { locales, type Locale } from "../i18n/locales";

type Copy = typeof en;

/** As packages/social/src/upload.mjs writes it. */
interface Slide {
  id: string;
  title: string;
  video: string;
  image: string;
  version: string;
  seconds: number;
  bytes: number;
}
interface Post {
  guide: string;
  lang: Locale;
  title: string;
  caption: string;
  postedAt: string;
  slides: Slide[];
}
/** No `lang`: the feed. With a `guide`: a post, on top of the profile. */
interface Route {
  lang?: Locale;
  guide?: string;
  slide?: number;
}
interface PostElement extends HTMLElement {
  /** Moves the carousel if it is in view. */
  step(by: number): boolean;
}

const BASE = "/preview/instagram";
const copies: Record<Locale, Copy> = { en, fr, de, it, es, pt, pl, ga };
const app = document.getElementById("app")!;
const browserLocale = locales.find((locale) => navigator.language.startsWith(locale)) ?? "en";

const handle = (lang: Locale) => `${lang}.psy.cards`;
const media = (slide: Slide, kind: "video" | "image") => `${BASE}/media/${slide[kind]}?v=${slide.version}`;
const count = (lang: Locale) => posts.filter((post) => post.lang === lang).length;
const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const address = ({ lang, guide, slide = 1 }: Route) =>
  BASE + (lang ? `/${handle(lang)}` : "") + (guide ? `/p/${guide}${slide > 1 ? `?slide=${slide}` : ""}` : "");

function readRoute(): Route {
  const [account, , guide] = location.pathname.slice(BASE.length + 1).toLowerCase().split("/");
  const lang = locales.find((locale) => account === handle(locale));
  return { lang, guide: (lang && guide) || undefined, slide: Math.max(1, Number(new URLSearchParams(location.search).get("slide")) || 1) };
}

/** Likes, follows and saves only exist in this browser. */
const marks = (() => {
  const key = "psy-instagram-preview";
  let all = new Set<string>();
  try { all = new Set(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch { /* blocked or damaged: start empty */ }
  return {
    has: (mark: string) => all.has(mark),
    set(mark: string, on: boolean) {
      all[on ? "add" : "delete"](mark);
      try { localStorage.setItem(key, JSON.stringify([...all])); } catch { /* blocked: lasts until the page closes */ }
    },
  };
})();

const icon = (paths: string, name = "") => `<svg viewBox="0 0 24 24" aria-hidden="true"${name ? ` class="${name}"` : ""}>${paths}</svg>`;
const heart = '<path d="M12 20.5S3 15.2 3 8.9A4.9 4.9 0 0 1 12 6.2a4.9 4.9 0 0 1 9 2.7c0 6.3-9 11.6-9 11.6Z"/>';
const icons = {
  home: icon('<path d="m3.5 10.5 8.5-7 8.5 7v10h-6v-6h-5v6h-6Z"/>', "icon-home"),
  heart: icon(heart),
  send: icon('<path d="M21 3 10.5 13.5M21 3l-6.6 18-3.9-7.5L3 9.6Z"/>'),
  save: icon('<path d="M5 3.5h14v17l-7-6-7 6Z"/>'),
  more: icon('<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></g>'),
  back: icon('<path d="m15 4-8 8 8 8"/>'),
  next: icon('<path d="m9 4 8 8-8 8"/>'),
  down: icon('<path d="m4 8 8 8 8-8"/>'),
  grid: icon('<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>'),
  slides: icon('<rect x="6.5" y="3.5" width="11" height="17" rx="2.5"/><path d="M3 7v10M21 7v10"/>'),
  stack: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="none"><path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v9a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 3 14.5Z"/><path d="M19 7.2v9.3a2.5 2.5 0 0 1-2.5 2.5H7.2A2.5 2.5 0 0 0 9.5 21h8.2a3.3 3.3 0 0 0 3.3-3.3V9.5a2.5 2.5 0 0 0-2-2.3Z"/></svg>',
  link: icon('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7L12 17"/>'),
  download: icon('<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>'),
  camera: icon('<path d="M4 7.5h3l1.8-2.5h6.4L17 7.5h3v11H4Z"/><circle cx="12" cy="12.7" r="3.3"/>'),
  check: icon('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
};
const avatar = (lang: Locale, size: "xs" | "s" | "m" | "l" | "xl") =>
  `<span class="ring ring--${size}"><img src="/appicon.png" alt=""><span class="code">${lang.toUpperCase()}</span></span>`;

let posts: Post[] = [];
let failed = false;
let route: Route = {};
let tab: "grid" | "slides" = "grid";
/** Where each feed or profile was scrolled to, and the slide each post was on. */
const scrolled = new Map<string, number>();
const reached = new Map<string, number>();

function go(next: Route, { replace = false } = {}): void {
  const inside = replace ? history.state?.inside : true;
  history[replace ? "replaceState" : "pushState"]({ inside }, "", address(next));
  render();
}

// ---------- Feed ----------

function problem(t: Copy): string {
  return `<div class="empty"><h2>${t.failed}</h2><button class="btn btn--blue" data-do="retry">${t.retry}</button></div>`;
}

function feed(): HTMLElement {
  const t = copies[browserLocale];
  const screen = document.createElement("main");
  screen.className = "screen";
  screen.lang = browserLocale;
  screen.innerHTML = `
    <header class="bar"><h1 class="wordmark">psy.cards</h1></header>
    <div class="scroll">
      <nav class="stories" aria-label="${t.switch}">${locales.map((lang) => `<button data-do="account" data-lang="${lang}">${avatar(lang, "xl")}${handle(lang)}</button>`).join("")}</nav>
      <div data-posts></div>
      ${failed ? problem(t)
        : posts.length ? `<div class="done">${icons.check}<h2>${t.caughtUp}</h2><p>${t.caughtUpText}</p></div>`
          : `<div class="empty">${icons.camera}<h2>${t.empty}</h2><p>${t.emptyText}</p></div>`}
      <p class="note">${t.preview}</p>
    </div>`;
  const list = screen.querySelector("[data-posts]")!;
  // The visitor's language first, as a feed would.
  const order = [...posts].sort((a, b) => Number(b.lang === browserLocale) - Number(a.lang === browserLocale));
  for (const post of order) list.append(postCard(post, reached.get(keyOf(post)) ?? 1, screen.querySelector(".scroll")!, t, browserLocale));
  return screen;
}

// ---------- Profile ----------

function profile(lang: Locale): HTMLElement {
  const t = copies[lang];
  const own = posts.filter((post) => post.lang === lang);
  const others = locales.filter((locale) => locale !== lang);
  const follows = marks.has(`follow:${lang}`);
  const screen = document.createElement("main");
  screen.className = "screen";
  screen.lang = lang;
  screen.innerHTML = `
    <header class="bar">
      <button class="switcher" data-do="accounts" aria-label="${t.switch}: ${handle(lang)}">${handle(lang)}${icons.down}</button>
    </header>
    <div class="scroll">
      <section class="profile">
        <div class="profile__top">
          ${avatar(lang, "l")}
          <div class="profile__side">
            <p class="name">psy.cards ${t.language}</p>
            <dl class="stats">
              <div><strong>${own.length}</strong>${t.post[own.length === 1 ? 0 : 1]}</div>
              <div><strong>${others.length + (follows ? 1 : 0)}</strong>${t.followers}</div>
              <div><strong>${others.length}</strong>${t.following}</div>
            </dl>
          </div>
        </div>
        <div class="bio"><p>${t.bio}</p><a href="/${lang === "en" ? "" : `${lang}/`}" target="_blank">${icons.link}psy.cards</a></div>
        <p class="mutual">${t.followedBy} ${others.map((other) => `<button data-do="account" data-lang="${other}">${handle(other)}</button>`).join(", ")}</p>
        <div class="actions">
          <button class="btn ${follows ? "" : "btn--blue"}" data-do="follow" aria-pressed="${follows}">${follows ? t.followed : t.follow}</button>
          <button class="btn" data-do="share">${t.share}</button>
        </div>
      </section>
      ${failed ? problem(t)
        : own.length ? `
      <div class="tabs" role="tablist">
        <button role="tab" data-do="tab" data-tab="grid" aria-selected="${tab === "grid"}" aria-label="${t.grid}">${icons.grid}</button>
        <button role="tab" data-do="tab" data-tab="slides" aria-selected="${tab === "slides"}" aria-label="${t.slides}">${icons.slides}</button>
      </div>
      <div class="grid" role="tabpanel">${tiles(own, t)}</div>`
          : `<div class="empty">${icons.camera}<h2>${t.empty}</h2><p>${t.emptyText}</p></div>`}
      <p class="note">${t.preview}</p>
    </div>`;
  return screen;
}

function tiles(own: Post[], t: Copy): string {
  const tile = (post: Post, index: number, label: string, mark: string) =>
    `<a class="tile" href="${address({ lang: post.lang, guide: post.guide, slide: index + 1 })}" data-do="open" data-guide="${post.guide}" data-slide="${index + 1}"><img src="${media(post.slides[index]!, "image")}" alt="${escape(label)}"${index > 11 ? ' loading="lazy"' : ""}>${mark}</a>`;
  if (tab === "slides") return own.flatMap((post) => post.slides.map((slide, i) => tile(post, i, `${t.slide} ${i + 1}: ${slide.title}`, ""))).join("");
  const filled = own.map((post) => tile(post, 0, post.title, icons.stack));
  // Empty squares show how the post sits in a grid.
  return filled.join("") + '<span class="tile tile--blank"></span>'.repeat(Math.max(0, 9 - filled.length));
}

// ---------- Posts ----------

const keyOf = (post: Post) => `${post.lang}/${post.guide}`;

function postScreen(lang: Locale, guide: string, slide: number): HTMLElement {
  const t = copies[lang];
  const own = posts.filter((post) => post.lang === lang);
  const screen = document.createElement("main");
  screen.className = "screen screen--post";
  screen.lang = lang;
  screen.innerHTML = `
    <header class="bar">
      <button data-do="back" aria-label="${t.back}">${icons.back}</button>
      <h1>${t.posts}<small>${handle(lang)}</small></h1>
    </header>
    <div class="scroll"></div>`;
  const list = screen.querySelector(".scroll")!;
  own.slice(own.findIndex((post) => post.guide === guide)).forEach((post, i) => list.append(postCard(post, i === 0 ? slide : 1, list, t, lang)));
  return screen;
}

/**
 * Only the cover gets a poster: its video starts with the finished picture,
 * the others build up from an empty one.
 *
 * `t` and `uiLocale`: the language of the app around the post, not of the post.
 */
function postCard(post: Post, start: number, scroller: Element, t: Copy, uiLocale: Locale): PostElement {
  const key = keyOf(post);
  const total = post.slides.length;
  const days = Math.round((Date.parse(post.postedAt) - Date.now()) / 864e5);
  const when = days > -7
    ? new Intl.RelativeTimeFormat(uiLocale, { numeric: "auto" }).format(days, "day")
    : new Intl.DateTimeFormat(uiLocale, { dateStyle: "long" }).format(new Date(post.postedAt));
  const el = document.createElement("article") as unknown as PostElement;
  el.className = "post";
  el.innerHTML = `
    <header class="post__head">
      <a href="${address({ lang: post.lang })}" data-do="account" data-lang="${post.lang}" aria-hidden="true" tabindex="-1">${avatar(post.lang, "s")}</a>
      <button class="name" data-do="account" data-lang="${post.lang}">${handle(post.lang)}</button>
      <button data-role="options" aria-label="${t.options}">${icons.more}</button>
    </header>
    <section class="carousel" aria-roledescription="carousel" aria-label="${escape(post.title)}">
      <ul class="track" tabindex="0" lang="${post.lang}">${post.slides.map((slide, i) => `<li aria-label="${i + 1}/${total}: ${escape(slide.title)}"><video muted loop playsinline preload="none" disablepictureinpicture${i === 0 ? ` poster="${media(slide, "image")}"` : ""}></video></li>`).join("")}</ul>
      <span class="count" aria-live="polite"></span>
      <button class="arrow arrow--previous" aria-label="${t.previous}">${icons.back}</button>
      <button class="arrow arrow--next" aria-label="${t.next}">${icons.next}</button>
    </section>
    <div class="post__bar">
      <button data-role="like" aria-label="${t.like}">${icons.heart}</button>
      <button data-role="send" aria-label="${t.send}">${icons.send}</button>
      <div class="dots" aria-hidden="true"><ul>${"<li></li>".repeat(total)}</ul></div>
      <button data-role="save" aria-label="${t.save}">${icons.save}</button>
    </div>
    <div class="post__text">
      <p data-role="likes"></p>
      <p lang="${post.lang}"><strong>${handle(post.lang)}</strong> ${escape(post.caption)}</p>
      <time datetime="${post.postedAt}">${when}</time>
    </div>`;

  const one = <T extends HTMLElement = HTMLElement>(selector: string) => el.querySelector<T>(selector)!;
  const track = one(".track");
  const videos = [...el.querySelectorAll("video")];
  const dots = [...el.querySelectorAll(".dots li")];
  let current = -1;
  let near = false;
  let visible = false;
  let firstDot = 0;
  let quiet = 0;

  /** Only the slide in view and its neighbours hold a video; phones allow few at once. */
  const update = () => videos.forEach((video, i) => {
    if (near && Math.abs(i - current) <= 1) {
      if (!video.src) {
        video.preload = "auto";
        video.src = media(post.slides[i]!, "video");
      }
    } else if (video.src) {
      video.removeAttribute("src");
      video.load();
    }
    if (i === current && visible) video.play().catch(() => { /* low power mode: the first frame stays */ });
    else video.pause();
  });

  const show = (index: number) => {
    if (index === current) return;
    current = index;
    reached.set(key, index + 1);
    update();
    videos.forEach((video, i) => { if (i !== index && video.readyState) video.currentTime = 0; });
    one(".count").textContent = `${index + 1}/${total}`;
    one(".count").classList.remove("is-quiet");
    clearTimeout(quiet);
    quiet = window.setTimeout(() => one(".count").classList.add("is-quiet"), 4000);
    one(".arrow--previous").hidden = index === 0;
    one(".arrow--next").hidden = index === total - 1;
    // A window of six dots, smaller where more follow.
    if (total > 6) firstDot = Math.min(Math.max(firstDot, index - 4), Math.max(0, index - 1), total - 6);
    one(".dots ul").style.transform = `translateX(${-firstDot * 10}px)`;
    dots.forEach((dot, i) => {
      dot.classList.toggle("is-current", i === index);
      dot.classList.toggle("is-small", total > 6 && ((i === firstDot && firstDot > 0) || (i === firstDot + 5 && firstDot + 6 < total)));
    });
    if (el.isConnected && route.guide === post.guide && route.lang === post.lang) {
      route.slide = index + 1;
      history.replaceState(history.state, "", address(route));
    }
  };
  const move = (index: number, behavior: ScrollBehavior = "smooth") =>
    track.scrollTo({ left: Math.max(0, Math.min(total - 1, index)) * track.clientWidth, behavior });

  track.addEventListener("scroll", () => show(Math.round(track.scrollLeft / track.clientWidth)), { passive: true });
  one(".arrow--previous").addEventListener("click", () => move(current - 1));
  one(".arrow--next").addEventListener("click", () => move(current + 1));
  el.step = (by) => {
    if (visible) move(current + by);
    return visible;
  };

  const paint = () => {
    const liked = marks.has(`like:${key}`);
    const saved = marks.has(`save:${key}`);
    one('[data-role="like"]').classList.toggle("is-liked", liked);
    one('[data-role="like"]').setAttribute("aria-pressed", String(liked));
    one('[data-role="save"]').classList.toggle("is-saved", saved);
    one('[data-role="save"]').setAttribute("aria-pressed", String(saved));
    one('[data-role="likes"]').innerHTML = liked ? `${t.likedBy} <strong>${t.you}</strong>` : t.first;
  };
  const toggle = (mark: string) => {
    marks.set(mark, !marks.has(mark));
    paint();
  };
  const here = () => address({ lang: post.lang, guide: post.guide, slide: current + 1 });
  one('[data-role="like"]').addEventListener("click", () => toggle(`like:${key}`));
  one('[data-role="save"]').addEventListener("click", () => toggle(`save:${key}`));
  one('[data-role="send"]').addEventListener("click", () => share(here(), post.title, t));
  one('[data-role="options"]').addEventListener("click", () => slideSheet(post, current, here(), t, uiLocale));

  // Double tap likes, with a heart where the finger was.
  let lastTap = -Infinity;
  track.addEventListener("click", (event) => {
    if (event.timeStamp - lastTap > 320) {
      lastTap = event.timeStamp;
      return;
    }
    lastTap = -Infinity;
    marks.set(`like:${key}`, true);
    paint();
    const box = one(".carousel").getBoundingClientRect();
    const template = document.createElement("template");
    template.innerHTML = `<svg class="burst" viewBox="0 0 24 24" style="left:${event.clientX - box.left}px;top:${event.clientY - box.top}px">${heart}</svg>`;
    const burst = template.content.firstElementChild!;
    burst.addEventListener("animationend", () => burst.remove());
    one(".carousel").append(burst);
  });

  paint();
  new IntersectionObserver((entries) => {
    near = entries.at(-1)!.isIntersecting;
    update();
  }, { root: scroller, rootMargin: "60% 0px" }).observe(one(".carousel"));
  new IntersectionObserver((entries) => {
    visible = entries.at(-1)!.isIntersecting;
    update();
  }, { root: scroller, threshold: 0.6 }).observe(one(".carousel"));
  // The right slide from the start, once there is a width to scroll by; and again when it changes.
  const index = Math.max(1, Math.min(start, total)) - 1;
  let width = 0;
  new ResizeObserver(() => {
    if (!track.clientWidth || track.clientWidth === width) return;
    const target = width ? current : index;
    width = track.clientWidth;
    move(target, "instant");
    show(target);
  }).observe(track);
  return el;
}

// ---------- Sheets ----------

function sheet(html: string, lang: Locale, label: string): HTMLDialogElement {
  const dialog = document.createElement("dialog");
  dialog.lang = lang;
  dialog.setAttribute("aria-label", label);
  dialog.innerHTML = html;
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || (event.target as Element).closest("[data-close]")) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

function accountSheet(): void {
  const active = route.lang;
  const ui = active ?? browserLocale;
  const dialog = sheet(locales.map((lang) => {
    const own = count(lang);
    return `<button class="sheet__row" data-close data-lang="${lang}"${lang === active ? ' aria-current="true" autofocus' : ""}>${avatar(lang, "m")}<span><strong>${handle(lang)}</strong><small>${copies[lang].language}, ${own} ${copies[lang].post[own === 1 ? 0 : 1]}</small></span><span class="check${lang === active ? " check--on" : ""}"></span></button>`;
  }).join(""), ui, copies[ui].switch);
  dialog.addEventListener("click", (event) => {
    const lang = (event.target as Element).closest<HTMLElement>("[data-lang]")?.dataset.lang as Locale | undefined;
    if (lang && lang !== active) go({ lang });
  });
}

function slideSheet(post: Post, index: number, link: string, t: Copy, uiLocale: Locale): void {
  const slide = post.slides[index]!;
  const size = new Intl.NumberFormat(uiLocale, { maximumFractionDigits: 1 }).format(slide.bytes / 1e6);
  const dialog = sheet(`
    <div class="sheet__info"><h2 lang="${post.lang}">${index + 1}/${post.slides.length} ${escape(slide.title)}</h2>
      <p>${t.hdr}, ${Math.round(slide.seconds)} s, ${size} MB</p><p>${matchMedia("(dynamic-range: high)").matches ? t.hdrYes : t.hdrNo}</p></div>
    <a class="sheet__row" data-close href="${media(slide, "video")}" download="${post.guide}-${post.lang}-${slide.video.split("/").pop()}">${icons.download}<span>${t.download}</span></a>
    <button class="sheet__row" data-close data-copy>${icons.link}<span>${t.copy}</span></button>`, uiLocale, t.options);
  dialog.querySelector("[data-copy]")!.addEventListener("click", () => copyLink(link, t));
}

function toast(text: string): void {
  app.querySelector(".toast")?.remove();
  const el = document.createElement("p");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.textContent = text;
  el.addEventListener("animationend", () => el.remove());
  app.append(el);
}

function copyLink(path: string, t: Copy): void {
  const link = new URL(path, location.origin).href;
  navigator.clipboard.writeText(link).then(() => toast(t.copied), () => toast(link));
}

function share(path: string, title: string, t: Copy): void {
  if (navigator.share) navigator.share({ title, url: new URL(path, location.origin).href }).catch(() => { /* closed */ });
  else copyLink(path, t);
}

// ---------- Navigation ----------

app.addEventListener("click", (event) => {
  const el = (event.target as Element).closest<HTMLElement>("[data-do]");
  if (!el || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  const { lang } = route;
  const actions: Record<string, () => void> = {
    home: () => (lang ? go({}) : app.querySelector(".scroll")?.scrollTo({ top: 0, behavior: "smooth" })),
    accounts: accountSheet,
    account: () => go({ lang: el.dataset.lang as Locale }),
    open: () => go({ lang, guide: el.dataset.guide, slide: Number(el.dataset.slide) }),
    // A shared link has no profile behind it yet.
    back: () => (history.state?.inside ? history.back() : go({ lang }, { replace: true })),
    follow: () => {
      marks.set(`follow:${lang}`, !marks.has(`follow:${lang}`));
      render();
    },
    share: () => lang && share(address({ lang }), handle(lang), copies[lang]),
    tab: () => {
      tab = el.dataset.tab as typeof tab;
      render();
    },
    retry: () => void load(),
  };
  actions[el.dataset.do!]?.();
});
addEventListener("popstate", () => render());
addEventListener("keydown", (event) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step || event.metaKey || event.altKey || document.querySelector("dialog")) return;
  const top = [...app.querySelectorAll(".screen:not(.is-leaving)")].at(-1);
  if ([...(top?.querySelectorAll<PostElement>(".post") ?? [])].some((post) => post.step(step))) event.preventDefault();
});

function render(): void {
  const before = route;
  route = readRoute();
  const { lang, guide, slide = 1 } = route;
  const ui = lang ?? browserLocale;
  const t = copies[ui];
  const isPost = Boolean(lang && guide && posts.some((post) => post.lang === lang && post.guide === guide));
  document.documentElement.lang = ui;
  document.title = `${lang ? handle(lang) : "PSY.CARDS"} · Instagram preview`;

  if (!app.querySelector(".stage")) app.innerHTML = '<div class="stage"></div><nav class="tabbar"></nav>';
  const stage = app.querySelector(".stage")!;
  app.querySelector(".tabbar")!.innerHTML = `
    <button data-do="home" aria-label="${t.home}"${lang ? "" : ' aria-current="page"'}>${icons.home}</button>
    <button data-do="account" data-lang="${ui}" aria-label="${t.profile}: ${handle(ui)}"${lang ? ' aria-current="page"' : ""}>${avatar(ui, "xs")}</button>`;

  // The feed or a profile is always there; a post slides in over its profile.
  const root = stage.querySelector<HTMLElement>(".screen:not(.screen--post)");
  const open = stage.querySelector<HTMLElement>(".screen--post:not(.is-leaving)");
  const name = lang ?? "feed";
  if (root?.dataset.name) scrolled.set(root.dataset.name, root.querySelector(".scroll")!.scrollTop);
  let current = root;
  if (!root || root.dataset.name !== name || !isPost) {
    current = lang ? profile(lang) : feed();
    current.dataset.name = name;
    root?.remove();
    stage.prepend(current);
    current.querySelector(".scroll")!.scrollTop = scrolled.get(name) ?? 0;
  }
  // Nobody can tab into the profile behind a post.
  current!.inert = isPost;

  if (isPost) {
    open?.remove();
    const screen = postScreen(lang!, guide!, slide);
    // Someone following a link to a post starts there.
    if (root) screen.classList.add("is-entering");
    stage.append(screen);
  } else if (open && before.lang === lang) {
    open.querySelectorAll("video").forEach((video) => video.pause());
    open.classList.add("is-leaving");
    open.addEventListener("animationend", (event) => event.target === open && open.remove());
  } else {
    open?.remove();
  }
}

async function load(): Promise<void> {
  try {
    const response = await fetch(`${BASE}/posts.json`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    posts = await response.json();
    failed = false;
  } catch (error) {
    console.error(error);
    failed = true;
  }
  render();
}
void load();
