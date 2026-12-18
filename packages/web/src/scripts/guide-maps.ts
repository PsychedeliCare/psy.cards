/**
 * /guides/maps: the reader sheet for chapters, checklists that remember their
 * ticks, read marks, the search, the street name lookup and "Draw a case".
 *
 * The reader is a fixed panel, not a `<dialog>`: the site's card modal has to
 * open above it when a chapter links to a substance. The open chapter lives
 * in the URL (`#screening`, `#screening--signs`), so Back closes the sheet.
 * Ticks and read marks stay in this browser (localStorage).
 */
import { closeComboModal } from "./combo-modal.ts";
import { lockPageScroll, unlockPageScroll } from "./scroll-lock.ts";

type Payload = {
  root: string;
  strings: Record<string, string>;
  chapters: Array<{ id: string; label: string; short: string; title: string }>;
  languages: Record<string, string>;
  /** name, substance, note, language, card href, card group */
  names: Array<[string, string, string, string, string, string]>;
};

type State = { read: string[]; ticks: Record<string, number[]>; last?: string };

const STORAGE_KEY = "psy.guide.maps.v1";
const SECTION_SEPARATOR = "--";
const MAX_NAMES = 40;
const MAX_HITS = 12;

const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

const fold = (text: string): string => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: Array<Node | string>): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (name === "text") element.textContent = value;
    else element.setAttribute(name, value);
  }
  element.append(...children);
  return element;
}

function loadState(): State {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<State> | null;
    return {
      read: Array.isArray(stored?.read) ? stored.read.filter((id): id is string => typeof id === "string") : [],
      ticks: stored?.ticks && typeof stored.ticks === "object" ? stored.ticks : {},
      last: typeof stored?.last === "string" ? stored.last : undefined,
    };
  } catch {
    return { read: [], ticks: {} };
  }
}

const INLINE_MARKS = new Set(["STRONG", "A", "EM", "MARK"]);
const hasOwnText = (element: Element): boolean =>
  Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== "");

/**
 * The text of a section as one would read it: a space between a heading, a
 * list item and the next paragraph, none inside a sentence with a bold word
 * or a link. Counters and button labels are left out.
 */
function readableText(root: HTMLElement): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = "";
  let lastRun: Element | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const content = node.textContent!;
    let run = node.parentElement!;
    if (!content.trim() || run.closest("[data-mg-count], button, .mg-sr")) continue;
    // A bold word or a link belongs to the sentence around it.
    while (INLINE_MARKS.has(run.tagName) && run.parentElement && hasOwnText(run.parentElement)) run = run.parentElement;
    text += (lastRun && run !== lastRun ? " " : "") + content;
    lastRun = run;
  }
  return text.replace(/\s+/g, " ").trim();
}

export function initGuideMaps(): void {
  const page = document.querySelector<HTMLElement>("[data-guide-maps]");
  const reader = document.querySelector<HTMLElement>("[data-mg-reader]");
  const payloadElement = document.getElementById("psy-guide-maps");
  if (!page || !reader || !payloadElement?.textContent) return;

  // A dialog only once the script runs: without it the chapters follow the page.
  reader.setAttribute("role", "dialog");
  reader.setAttribute("aria-modal", "true");

  const payload = JSON.parse(payloadElement.textContent) as Payload;
  const strings = payload.strings;
  const panel = reader.querySelector<HTMLElement>("[data-mg-panel]")!;
  const scroller = reader.querySelector<HTMLElement>("[data-mg-scroll]")!;
  const where = reader.querySelector<HTMLElement>("[data-mg-where]")!;
  const scrollbar = reader.querySelector<HTMLElement>("[data-mg-scrollbar]")!;
  const articles = new Map(Array.from(reader.querySelectorAll<HTMLElement>("[data-mg-chapter]"), (article) => [article.dataset.mgChapter!, article]));
  const order = payload.chapters.map((chapter) => chapter.id);
  const chapterInfo = new Map(payload.chapters.map((chapter) => [chapter.id, chapter]));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const state = loadState();
  const save = (): void => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Private mode or a full disk: the guide works without remembering.
    }
  };

  /* ---------- Read marks ---------- */

  function renderRead(): void {
    const read = new Set(state.read.filter((id) => articles.has(id)));
    for (const tile of page!.querySelectorAll<HTMLElement>("[data-mg-tile]")) {
      const done = read.has(tile.dataset.mgTile!);
      tile.dataset.read = String(done);
      tile.querySelector<HTMLElement>("[data-mg-read-flag]")!.hidden = !done;
    }
    for (const button of reader!.querySelectorAll<HTMLButtonElement>("[data-mg-read]")) {
      const done = read.has(button.dataset.mgRead!);
      button.setAttribute("aria-pressed", String(done));
      const label = button.querySelector<HTMLElement>("span")!;
      label.textContent = done ? label.dataset.on! : label.dataset.off!;
    }
    const progress = page!.querySelector<HTMLElement>("[data-mg-progress-all]");
    if (progress) {
      progress.hidden = read.size === 0;
      progress.style.setProperty("--done", String(read.size / order.length));
      const label = progress.querySelector<HTMLElement>("[data-template]")!;
      label.textContent = fill(label.dataset.template!, { done: read.size, total: order.length });
    }
    // The main button picks up where the visitor left off.
    const resume = page!.querySelector<HTMLAnchorElement>("[data-mg-resume]");
    const last = state.last && articles.has(state.last) ? state.last : undefined;
    if (resume && last) {
      const next = read.has(last) ? order[order.indexOf(last) + 1] ?? last : last;
      resume.href = `#${next}`;
      resume.dataset.mgOpen = next;
      resume.querySelector("span")!.textContent = fill(strings.resume!, { chapter: chapterInfo.get(next)!.short });
    }
  }

  function setRead(id: string, done: boolean): void {
    const has = state.read.includes(id);
    if (done && !has) state.read.push(id);
    else if (!done && has) state.read = state.read.filter((entry) => entry !== id);
    else return;
    save();
    renderRead();
  }

  /* ---------- Checklists ---------- */

  const checklistTotals = new Map<string, number>();
  for (const list of reader.querySelectorAll<HTMLElement>("[data-mg-checklist]")) {
    checklistTotals.set(list.dataset.mgChecklist!, Number(list.dataset.mgTotal));
  }

  /** Every copy of a checklist: the one in its chapter and, while open, the one in the sheet. */
  const checklistCopies = (key: string): HTMLElement[] =>
    Array.from(document.querySelectorAll<HTMLElement>(`[data-mg-checklist="${CSS.escape(key)}"]`));

  function renderChecklist(key: string): void {
    const total = checklistTotals.get(key) ?? 0;
    const ticked = new Set((state.ticks[key] ?? []).filter((index) => index < total));
    for (const list of checklistCopies(key)) {
      for (const input of list.querySelectorAll<HTMLInputElement>("[data-mg-item]")) {
        input.checked = ticked.has(Number(input.dataset.mgItem));
      }
      const count = list.querySelector<HTMLElement>("[data-mg-count]");
      if (count) count.textContent = fill(count.dataset.template!, { done: ticked.size, total });
      list.dataset.complete = String(total > 0 && ticked.size === total);
      const clear = list.querySelector<HTMLElement>("[data-mg-clear]");
      if (clear) clear.hidden = ticked.size === 0;
    }
    for (const count of page!.querySelectorAll<HTMLElement>(`[data-mg-count="${CSS.escape(key)}"]`)) {
      count.textContent = fill(count.dataset.template!, { done: ticked.size, total });
    }
    for (const ring of page!.querySelectorAll<HTMLElement>(`[data-mg-ring="${CSS.escape(key)}"]`)) {
      ring.style.setProperty("--done", String(total ? ticked.size / total : 0));
      ring.dataset.complete = String(total > 0 && ticked.size === total);
    }
    const reset = page!.querySelector<HTMLElement>("[data-mg-reset-lists]");
    if (reset) reset.hidden = !Object.values(state.ticks).some((ticks) => ticks.length > 0);
  }

  function setTicks(key: string, ticks: number[]): void {
    if (ticks.length) state.ticks[key] = [...new Set(ticks)].sort((a, b) => a - b);
    else delete state.ticks[key];
    save();
    renderChecklist(key);
  }

  document.addEventListener("change", (event) => {
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    const list = input?.closest<HTMLElement>("[data-mg-checklist]");
    if (!input?.dataset.mgItem || !list) return;
    const key = list.dataset.mgChecklist!;
    const index = Number(input.dataset.mgItem);
    const ticks = (state.ticks[key] ?? []).filter((entry) => entry !== index);
    setTicks(key, input.checked ? [...ticks, index] : ticks);
  });

  /* ---------- The reader ---------- */

  let current: string | null = null;
  let returnFocus: HTMLElement | null = null;
  let background: HTMLElement[] = [];

  const isOpen = (): boolean => reader.dataset.open === "true";
  const cardModalOpen = (): boolean => Boolean(document.querySelector('[data-modal-root][data-open="true"]'));

  function parseAnchor(anchor: string): { chapter: string; section?: HTMLElement } | null {
    const [chapter = "", section] = anchor.split(SECTION_SEPARATOR);
    if (!articles.has(chapter)) return null;
    const target = section ? document.getElementById(anchor) : null;
    return { chapter, section: target && articles.get(chapter)!.contains(target) ? target : undefined };
  }

  const anchorFromUrl = (): string => decodeURIComponent(window.location.hash.slice(1));

  function setBackgroundInert(inert: boolean): void {
    if (inert) {
      background = Array.from(document.body.children).filter(
        (element): element is HTMLElement =>
          element instanceof HTMLElement &&
          element !== reader &&
          !element.matches("script, template, dialog, [data-modal-slot], .search-root, .search-palette, [data-body-dock], [data-body-show]") &&
          !element.inert,
      );
      for (const element of background) element.inert = true;
    } else {
      for (const element of background) element.inert = false;
      background = [];
    }
  }

  function updateScrollbar(): void {
    const max = scroller.scrollHeight - scroller.clientHeight;
    const done = max > 0 ? Math.min(1, scroller.scrollTop / max) : 1;
    scrollbar.style.transform = `scaleX(${done})`;
    // Reaching the end of a chapter marks it as read.
    if (current && isOpen() && max > 0 && scroller.scrollTop >= max - 48) setRead(current, true);
  }

  function show(anchor: string): boolean {
    const target = parseAnchor(anchor);
    if (!target) return false;
    const changed = current !== target.chapter;
    current = target.chapter;
    for (const [id, article] of articles) article.hidden = id !== current;
    const info = chapterInfo.get(current)!;
    where.textContent = `${info.label} · ${info.short}`;
    const index = order.indexOf(current);
    reader.querySelector<HTMLButtonElement>('[data-mg-step="-1"]')!.disabled = index <= 0;
    reader.querySelector<HTMLButtonElement>('[data-mg-step="1"]')!.disabled = index >= order.length - 1;

    if (!isOpen()) {
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      reader.dataset.open = "true";
      lockPageScroll();
      setBackgroundInert(true);
    }
    if (target.section) {
      // After layout: a chapter that was hidden has no offsets yet.
      requestAnimationFrame(() => {
        scroller.scrollTo({ top: target.section!.offsetTop - 8, behavior: changed || reducedMotion.matches ? "auto" : "smooth" });
        target.section!.dataset.flash = "true";
        window.setTimeout(() => delete target.section!.dataset.flash, 1400);
      });
    } else if (changed) {
      scroller.scrollTop = 0;
    }
    if (changed || document.activeElement === document.body) panel.focus({ preventScroll: true });
    if (state.last !== current) {
      state.last = current;
      save();
      renderRead();
    }
    requestAnimationFrame(updateScrollbar);
    return true;
  }

  function hide(): void {
    if (!isOpen()) return;
    reader.dataset.open = "false";
    current = null;
    setBackgroundInert(false);
    unlockPageScroll();
    const focus = returnFocus;
    returnFocus = null;
    if (focus?.isConnected) focus.focus({ preventScroll: true });
  }

  /** Opens a chapter (or one of its sections) and puts it in the URL. */
  function open(anchor: string): void {
    if (!parseAnchor(anchor)) return;
    const url = `${window.location.pathname}${window.location.search}#${anchor}`;
    if (isOpen()) history.replaceState(history.state, "", url);
    else history.pushState({ ...history.state, mgReader: true }, "", url);
    show(anchor);
  }

  function close(): void {
    if (!isOpen()) return;
    // Opened from this page: Back is the way out, and it keeps the history clean.
    if (history.state?.mgReader) history.back();
    else {
      history.replaceState(history.state, "", window.location.pathname + window.location.search);
      hide();
    }
  }

  /** Makes the sheet match the URL: after Back, Forward or a typed fragment. */
  function sync(): void {
    // While a card is open the URL is the card's, and the sheet stays as it is.
    if (cardModalOpen()) return;
    if (!show(anchorFromUrl())) hide();
  }

  window.addEventListener("popstate", sync);
  window.addEventListener("hashchange", sync);
  scroller.addEventListener("scroll", updateScrollbar, { passive: true });

  // The card modal gives the page back when it closes: it unlocks the scroll
  // and lifts `inert` from what it had taken. While the sheet is still open
  // (a card opened from a chapter, or a chapter opened from a card), take the
  // page behind the sheet again.
  const slot = document.querySelector("[data-modal-slot]");
  if (slot) {
    new MutationObserver(() => {
      if (!isOpen() || cardModalOpen()) return;
      lockPageScroll();
      setBackgroundInert(false);
      setBackgroundInert(true);
      if (!reader.contains(document.activeElement)) panel.focus({ preventScroll: true });
    }).observe(slot, { subtree: true, attributes: true, attributeFilter: ["data-open"] });
  }

  /* ---------- Sheets ---------- */

  const sheet = document.querySelector<HTMLDialogElement>("[data-mg-sheet]")!;
  const sheetKicker = sheet.querySelector<HTMLElement>("[data-mg-sheet-kicker]")!;
  const sheetTitle = sheet.querySelector<HTMLElement>("[data-mg-sheet-title]")!;
  const sheetBody = sheet.querySelector<HTMLElement>("[data-mg-sheet-body]")!;
  const sheetMore = sheet.querySelector<HTMLButtonElement>("[data-mg-sheet-more]")!;
  const sheetAgain = sheet.querySelector<HTMLButtonElement>("[data-mg-sheet-again]")!;
  let sheetAnchor = "";

  function openSheet(options: { kicker: string; title: string; body: Node[]; anchor: string; more: string; again?: boolean }): void {
    sheetKicker.textContent = options.kicker;
    sheetTitle.textContent = options.title;
    sheetBody.replaceChildren(...options.body);
    sheetAnchor = options.anchor;
    sheetMore.textContent = options.more;
    sheetMore.hidden = false;
    sheetAgain.hidden = !options.again;
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
  }

  /** A checklist on its own. Its ticks are the same ones as in the chapter. */
  function openChecklist(key: string): void {
    const source = reader!.querySelector<HTMLElement>(`[data-mg-checklist="${CSS.escape(key)}"]`);
    if (!source) return;
    const copy = source.cloneNode(true) as HTMLElement;
    copy.removeAttribute("id");
    copy.querySelector("legend")?.remove();
    const [chapter = ""] = key.split("/");
    const info = chapterInfo.get(chapter)!;
    openSheet({
      kicker: `${info.label} · ${info.short}`,
      title: source.querySelector("legend span")?.textContent ?? "",
      body: [copy],
      anchor: source.closest<HTMLElement>("[data-mg-section]")?.id ?? chapter,
      more: info.short,
    });
    renderChecklist(key);
  }

  const cases = Array.from(reader.querySelectorAll<HTMLElement>("[data-mg-case]"));
  let lastCase = -1;

  /** A case with its answer folded away, to think about first. */
  function drawCase(): void {
    if (!cases.length) return;
    let index = Math.floor(Math.random() * cases.length);
    if (cases.length > 1 && index === lastCase) index = (index + 1) % cases.length;
    lastCase = index;
    const source = cases[index]!;
    const context = h("p", { class: "mg-case__context" });
    context.innerHTML = source.querySelector(".mg-case__context")!.innerHTML;
    const situation = source.querySelector<HTMLElement>("[data-mg-case-situation]")!.cloneNode(true) as HTMLElement;
    const reveal = (document.querySelector<HTMLTemplateElement>("[data-mg-reveal-template]")!.content.firstElementChild!.cloneNode(true)) as HTMLElement;
    reveal.append(...Array.from(source.querySelector<HTMLElement>("[data-mg-case-answer]")!.cloneNode(true).childNodes));
    const chapter = source.closest<HTMLElement>("[data-mg-chapter]")!.dataset.mgChapter!;
    openSheet({
      kicker: fill(strings.caseKicker!, { n: index + 1, total: cases.length }),
      title: source.querySelector("summary strong")?.textContent ?? "",
      body: [context, situation, reveal],
      anchor: source.closest<HTMLElement>("[data-mg-section]")?.id ?? chapter,
      more: chapterInfo.get(chapter)!.short,
      again: true,
    });
  }

  sheet.addEventListener("click", (event) => {
    const target = event.target as Element;
    if (target === sheet || target.closest("[data-mg-sheet-close]")) {
      sheet.close();
    } else if (target.closest("[data-mg-sheet-again]")) {
      drawCase();
    } else if (target.closest("[data-mg-sheet-more]")) {
      sheet.close();
      open(sheetAnchor);
    } else if (target.closest("a[data-substance], a[data-mg-open]")) {
      // Cards and chapters open beneath a dialog, so it makes way for them.
      sheet.close();
    }
  });

  /* ---------- Clicks and keys ---------- */

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target as Element;

    const opener = target.closest<HTMLElement>("[data-mg-open]");
    if (opener) {
      event.preventDefault();
      const anchor = opener.dataset.mgOpen!;
      // From a card of the essentials: the card closes, then the chapter opens.
      if (cardModalOpen()) void closeComboModal().then(() => open(anchor));
      else open(anchor);
      return;
    }
    if (target.closest("[data-mg-close]")) return close();

    const step = target.closest<HTMLElement>("[data-mg-step]");
    if (step && current) {
      const next = order[order.indexOf(current) + Number(step.dataset.mgStep)];
      if (next) open(next);
      return;
    }
    const readMark = target.closest<HTMLElement>("[data-mg-read]");
    if (readMark) return setRead(readMark.dataset.mgRead!, readMark.getAttribute("aria-pressed") !== "true");

    const clear = target.closest<HTMLElement>("[data-mg-clear]");
    if (clear) return setTicks(clear.closest<HTMLElement>("[data-mg-checklist]")!.dataset.mgChecklist!, []);

    const listRow = target.closest<HTMLElement>("[data-mg-sheet-list]");
    if (listRow) {
      event.preventDefault();
      return openChecklist(listRow.dataset.mgSheetList!);
    }
    if (target.closest("[data-mg-draw]")) return drawCase();

    if (target.closest("[data-mg-reset-lists]") && window.confirm(strings.resetConfirm)) {
      const keys = Object.keys(state.ticks);
      state.ticks = {};
      save();
      keys.forEach(renderChecklist);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (!isOpen() || event.defaultPrevented || cardModalOpen() || sheet.open) return;
    if (document.querySelector('.search-palette[data-open="true"]')) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]")) return;
      const next = current && order[order.indexOf(current) + (event.key === "ArrowRight" ? 1 : -1)];
      if (next) open(next);
    }
  });

  /* ---------- Search ---------- */

  const search = page.querySelector<HTMLElement>("[data-mg-search]");
  if (search) {
    const input = search.querySelector<HTMLInputElement>("[data-mg-search-input]")!;
    const status = search.querySelector<HTMLElement>("[data-mg-search-status]")!;
    const results = search.querySelector<HTMLOListElement>("[data-mg-search-results]")!;
    const partsOfPage = Array.from(page.querySelectorAll<HTMLElement>("[data-mg-part]"));
    type Entry = { anchor: string; chapter: string; title: string; text: string; folded: string };
    let index: Entry[] | null = null;

    /** Built from the chapters in the page the first time someone searches. */
    const entries = (): Entry[] => {
      index ??= Array.from(reader!.querySelectorAll<HTMLElement>("[data-mg-section]"), (section) => {
        const text = readableText(section);
        return {
          anchor: section.id,
          chapter: section.closest<HTMLElement>("[data-mg-chapter]")!.dataset.mgChapter!,
          title: section.dataset.mgTitle!,
          text,
          folded: fold(text),
        };
      });
      return index;
    };

    const snippet = (entry: Entry, query: string): HTMLElement => {
      const at = entry.folded.indexOf(query);
      const from = Math.max(0, entry.text.lastIndexOf(" ", Math.max(0, at - 50)));
      const to = Math.min(entry.text.length, at + query.length + 90);
      const line = h("span", { class: "mg-hit__text" });
      line.append(
        (from > 0 ? "… " : "") + entry.text.slice(from, at).trimStart(),
        h("mark", { text: entry.text.slice(at, at + query.length) }),
        entry.text.slice(at + query.length, to) + (to < entry.text.length ? " …" : ""),
      );
      return line;
    };

    const run = (): void => {
      const query = fold(input.value.trim());
      const active = query.length >= 2;
      results.hidden = !active;
      for (const part of partsOfPage) part.hidden = active;
      if (!active) {
        status.textContent = "";
        results.replaceChildren();
        return;
      }
      const hits = entries().filter((entry) => entry.folded.includes(query));
      status.textContent = hits.length === 0
        ? fill(strings.searchEmpty!, { query: input.value.trim() })
        : hits.length === 1 ? strings.searchOne! : fill(strings.searchCount!, { count: hits.length });
      results.replaceChildren(
        ...hits.slice(0, MAX_HITS).map((entry) => {
          const info = chapterInfo.get(entry.chapter)!;
          return h("li", {},
            h("a", { class: "mg-hit", href: `#${entry.anchor}`, "data-mg-open": entry.anchor },
              h("span", { class: "mg-hit__where", text: `${info.label} · ${info.short}` }),
              h("strong", { text: entry.title }),
              snippet(entry, query),
            ),
          );
        }),
      );
    };

    search.hidden = false;
    input.addEventListener("input", run);
  }

  /* ---------- Street names ---------- */

  const names = page.querySelector<HTMLElement>("[data-mg-names]");
  if (names) {
    const input = names.querySelector<HTMLInputElement>("[data-mg-names-input]")!;
    const status = names.querySelector<HTMLElement>("[data-mg-names-status]")!;
    const results = names.querySelector<HTMLUListElement>("[data-mg-names-results]")!;
    const buttons = Array.from(names.querySelectorAll<HTMLButtonElement>("[data-mg-lang]"));
    const folded = payload.names.map(([name, substance]) => [fold(name), fold(substance)] as const);
    let language = "";

    const run = (): void => {
      const query = fold(input.value.trim());
      if (query.length < 2) {
        status.textContent = strings.namesHint!;
        results.replaceChildren();
        return;
      }
      const hits: number[] = [];
      payload.names.forEach((entry, i) => {
        if (language && entry[3] !== language) return;
        const [name, substance] = folded[i]!;
        if (name.includes(query) || substance.includes(query)) hits.push(i);
      });
      // Names that start with what was typed come first.
      hits.sort((a, b) => Number(folded[b]![0].startsWith(query)) - Number(folded[a]![0].startsWith(query)));
      status.textContent = hits.length === 0
        ? strings.namesEmpty!
        : hits.length > MAX_NAMES ? fill(strings.namesMore!, { count: hits.length - MAX_NAMES }) : fill(strings.namesCount!, { count: hits.length });
      results.replaceChildren(
        ...hits.slice(0, MAX_NAMES).map((i) => {
          const [name, substance, note, lang, href, group] = payload.names[i]!;
          const what = href
            ? h("a", { class: `mg-name__substance group-${group}`, href, "data-substance": href, text: substance })
            : h("span", { class: "mg-name__substance", text: substance });
          return h("li", { class: "mg-name" },
            h("span", { class: "mg-name__lang", title: payload.languages[lang] ?? lang, text: lang.toUpperCase() }),
            h("strong", { lang, text: name }),
            h("span", { class: "mg-name__arrow", "aria-hidden": "true", text: "→" }),
            h("span", { class: "mg-name__what" }, what, ...(note ? [h("small", { text: note })] : [])),
          );
        }),
      );
    };

    names.hidden = false;
    input.addEventListener("input", run);
    for (const button of buttons) {
      button.addEventListener("click", () => {
        language = button.dataset.mgLang ?? "";
        for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
        run();
      });
    }
  }

  /* ---------- Start ---------- */

  renderRead();
  for (const key of checklistTotals.keys()) renderChecklist(key);
  // A link straight to a chapter. A card link (`?card=`) is the card modal's.
  if (!new URLSearchParams(window.location.search).has("card")) show(anchorFromUrl());
}
