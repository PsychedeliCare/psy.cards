/**
 * The chemsex guide as an Instagram carousel.
 *
 * Text, drawings and icons come from the built guide page, so this file only
 * says which slides to use and what differs. Instagram allows 20 videos per
 * carousel; the guide has 22 slides. Left out:
 * - pyrovalerones: the potency claim needs the context a post can't give;
 * - sources: every video names its own sources.
 */
export default {
  guide: "chemsex",
  languages: ["en", "de"],
  copy: {
    en: { swipe: "Swipe", sources: "Sources", lookUp: "Look up substances and combinations" },
    de: { swipe: "Weiterwischen", sources: "Quellen", lookUp: "Substanzen und Kombinationen nachschlagen" },
  },
  // `seconds` overrides the length worked out from the amount of text.
  slides: [
    { id: "cover", seconds: 8 },
    { id: "what" },
    { id: "why" },
    { id: "survey", hide: [".gd-segments"] },
    { id: "classes" },
    { id: "meth" },
    { id: "cathinones" },
    { id: "alcohol" },
    { id: "ghb" },
    { id: "cocaineMdma", hide: [".gd-plus"] },
    { id: "ketamine" },
    { id: "poppers" },
    { id: "pde5" },
    { id: "opioids" },
    { id: "stimPde5" },
    { id: "poppersPde5" },
    { id: "interactions", hide: [".gd-row__chips"] },
    { id: "harmReduction" },
    { id: "emergency" },
    { id: "practice" },
  ],
};
