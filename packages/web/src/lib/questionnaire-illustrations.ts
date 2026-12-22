/**
 * Bespoke monoline + accent + dashed-construction SVG illustrations for the
 * MEQ-30 and SPSI questionnaires, harmonised with psy.cards's `.psy-fx-art`
 * visual language (`.fx-line`, `.fx-accent`, `.fx-ghost`, `.fx-dot`).
 */
import type { MeqSubscaleId, QuestionnaireId, SpsiDomainId } from "../data/questionnaires";

export type QuestionnaireArtKey =
  | "meq-hero"
  | "spsi-hero"
  | "meq-mystical"
  | "meq-positiveMood"
  | "meq-transcendence"
  | "meq-ineffability"
  | "spsi-somatic"
  | "spsi-cognitive"
  | "spsi-affective"
  | "spsi-reality"
  | "spsi-perceptual";

const ARTWORK: Record<QuestionnaireArtKey, string> = {
  "meq-hero": `
    <circle class="fx-ghost" cx="140" cy="56" r="48" />
    <circle class="fx-ghost" cx="140" cy="56" r="34" />
    <path class="fx-ghost" d="M32 56h216M140 6v100M92 18l96 76M188 18l-96 76" />
    <circle class="fx-line" cx="122" cy="56" r="26" />
    <circle class="fx-line" cx="158" cy="56" r="26" />
    <circle class="fx-accent" cx="140" cy="38" r="22" />
    <circle class="fx-accent" cx="140" cy="74" r="22" />
    <polygon class="fx-accent" points="140,12 178,56 140,100 102,56" />
    <circle class="fx-line" cx="140" cy="56" r="10" />
    <circle class="fx-dot" cx="140" cy="56" r="3.2" />
    <circle class="fx-dot" cx="140" cy="12" r="2.2" />
    <circle class="fx-dot" cx="178" cy="56" r="2.2" />
    <circle class="fx-dot" cx="140" cy="100" r="2.2" />
    <circle class="fx-dot" cx="102" cy="56" r="2.2" />
    <circle class="fx-dot" cx="68" cy="56" r="1.8" />
    <circle class="fx-dot" cx="212" cy="56" r="1.8" />
  `,
  "spsi-hero": `
    <path class="fx-ghost" d="M28 56h224M140 10v92" />
    <circle class="fx-ghost" cx="140" cy="56" r="44" />
    <circle class="fx-line" cx="140" cy="56" r="29" />
    <path class="fx-line" d="M140 21v10M140 81v10M105 56h10M165 56h10" />
    <path class="fx-accent" d="M34 56h44l9-14 11 30 14-44 14 56 12-36 9 8h28c14 0 22-14 34-14s18 14 37 14" />
    <rect class="fx-ghost" x="196" y="24" width="46" height="20" rx="4" />
    <path class="fx-line" d="M204 34h16M226 30l6 4-6 4" />
    <circle class="fx-dot" cx="122" cy="28" r="2.6" />
    <circle class="fx-dot" cx="136" cy="84" r="2.4" />
    <circle class="fx-dot" cx="140" cy="56" r="2.8" />
    <circle class="fx-dot" cx="209" cy="42" r="2.2" />
  `,
  "meq-mystical": `
    <circle class="fx-ghost" cx="140" cy="56" r="46" />
    <path class="fx-ghost" d="M48 56h184M140 10v92" />
    <circle class="fx-line" cx="121" cy="56" r="30" />
    <circle class="fx-line" cx="159" cy="56" r="30" />
    <path class="fx-accent" d="M140 18c18 12 28 24 28 38s-10 26-28 38c-18-12-28-24-28-38s10-26 28-38Z" />
    <polygon class="fx-line" points="140,28 164,56 140,84 116,56" />
    <circle class="fx-dot" cx="140" cy="56" r="3.2" />
    <circle class="fx-dot" cx="140" cy="18" r="2" />
    <circle class="fx-dot" cx="140" cy="94" r="2" />
  `,
  "meq-positiveMood": `
    <path class="fx-ghost" d="M36 78h208" />
    <circle class="fx-ghost" cx="140" cy="56" r="42" />
    <path class="fx-accent" d="M140 18c11 15 11 27 0 38-11-11-11-23 0-38ZM140 94c11-15 11-27 0-38-11 11-11 23 0 38ZM102 56c15-11 27-11 38 0-11 11-23 11-38 0ZM178 56c-15-11-27-11-38 0 11 11 23 11 38 0Z" />
    <path class="fx-line" d="M113 29c17 4 25 12 27 27-15-2-23-10-27-27ZM167 29c-17 4-25 12-27 27 15-2 23-10 27-27ZM113 83c17-4 25-12 27-27-15 2-23 10-27 27ZM167 83c-17-4 25-12 27-27-15 2-23 10-27 27Z" />
    <path class="fx-ghost" d="M68 36l16 8M212 36l-16 8M68 76l16-8M212 76l-16-8" />
    <circle class="fx-dot" cx="140" cy="56" r="3" />
  `,
  "meq-transcendence": `
    <ellipse class="fx-ghost" cx="140" cy="56" rx="74" ry="26" transform="rotate(-12 140 56)" />
    <ellipse class="fx-line" cx="140" cy="56" rx="52" ry="18" transform="rotate(14 140 56)" />
    <path class="fx-line" d="M114 18h52M114 94h52" />
    <path class="fx-accent" d="M118 18c0 22 22 28 22 38s-22 16-22 38M162 18c0 22-22 28-22 38s22 16 22 38" />
    <path class="fx-ghost" d="M40 56h54M186 56h54" />
    <circle class="fx-dot" cx="140" cy="56" r="2.8" />
    <circle class="fx-dot" cx="204" cy="42" r="2.2" />
    <circle class="fx-dot" cx="76" cy="70" r="2.2" />
  `,
  "meq-ineffability": `
    <path class="fx-ghost" d="M36 56h208" />
    <path class="fx-line" d="M40 56c10-28 20-28 30 0s20 26 30 0 18-18 28 0" />
    <path class="fx-accent" d="M128 56c10-10 20 8 30-4" />
    <path class="fx-ghost" d="M162 50c18-18 38-24 66-28M166 62c20 14 40 20 62 22" />
    <circle class="fx-dot" cx="172" cy="38" r="2.4" />
    <circle class="fx-dot" cx="192" cy="28" r="2" />
    <circle class="fx-dot" cx="214" cy="44" r="2.6" />
    <circle class="fx-dot" cx="186" cy="68" r="2" />
    <circle class="fx-dot" cx="208" cy="76" r="1.8" />
    <circle class="fx-dot" cx="228" cy="56" r="2.2" />
  `,
  "spsi-somatic": `
    <path class="fx-ghost" d="M34 58h212" />
    <circle class="fx-ghost" cx="140" cy="56" r="40" />
    <path class="fx-line" d="M42 32c44 4 64 16 98 16s54-12 98-16M42 82c44-4 64-16 98-16s54 12 98 16" />
    <path class="fx-accent" d="M42 58h48l9-14 10 28 14-46 14 60 11-36 9 8h81" />
    <circle class="fx-dot" cx="123" cy="26" r="2.6" />
    <circle class="fx-dot" cx="137" cy="86" r="2.2" />
  `,
  "spsi-cognitive": `
    <rect class="fx-ghost" x="72" y="22" width="60" height="54" rx="6" />
    <rect class="fx-line" x="90" y="29" width="60" height="54" rx="6" />
    <rect class="fx-accent" x="108" y="36" width="60" height="54" rx="6" />
    <path class="fx-ghost" d="M120 52h36M120 63h28M120 74h18" />
    <path class="fx-accent" d="M174 52c16-14 32-16 54-10M174 66c18 12 34 14 52 6" />
    <circle class="fx-dot" cx="120" cy="52" r="2" />
    <circle class="fx-dot" cx="228" cy="42" r="2.4" />
    <circle class="fx-dot" cx="226" cy="72" r="2.2" />
  `,
  "spsi-affective": `
    <circle class="fx-ghost" cx="104" cy="56" r="34" />
    <path class="fx-accent" d="M84 56c4-20 30-24 36-8 6 15-20 26-32 12-10-14 12-34 32-22 18 10 10 38-12 38" />
    <path class="fx-line" d="M142 64h94" />
    <path class="fx-accent" d="M168 64a22 22 0 0 1 44 0" />
    <path class="fx-ghost" d="M156 74h68M168 83h44" />
    <circle class="fx-dot" cx="190" cy="42" r="2.4" />
  `,
  "spsi-reality": `
    <rect class="fx-line" x="84" y="18" width="112" height="76" rx="4" />
    <rect class="fx-ghost" x="98" y="28" width="84" height="56" rx="3" transform="rotate(6 140 56)" />
    <circle class="fx-ghost" cx="126" cy="58" r="20" />
    <circle class="fx-accent" cx="154" cy="50" r="20" />
    <path class="fx-line" d="M126 58l28-8" />
    <circle class="fx-dot" cx="126" cy="58" r="2.2" />
    <circle class="fx-dot" cx="154" cy="50" r="2.6" />
  `,
  "spsi-perceptual": `
    <path class="fx-line" d="M46 56c18-22 40-30 64-30s46 8 64 30c-18 22-40 30-64 30s-46-8-64-30Z" />
    <circle class="fx-accent" cx="110" cy="56" r="16" />
    <circle class="fx-dot" cx="110" cy="56" r="2.6" />
    <path class="fx-accent" d="M204 28a28 28 0 1 0 26 42 22 22 0 0 1-26-42Z" />
    <path class="fx-ghost" d="M176 42c8-8 14-8 20 0M176 70c8 8 14 8 20 0" />
    <circle class="fx-dot" cx="228" cy="36" r="2" />
  `,
};

export function renderQuestionnaireArt(key: QuestionnaireArtKey, className = "qn-art"): string {
  const body = ARTWORK[key];
  return `<figure class="psy-fx-art ${className}" data-fx="${key}" aria-hidden="true"><svg class="psy-fx-art__svg" viewBox="0 0 280 112" fill="none" aria-hidden="true" focusable="false">${body}</svg></figure>`;
}

export function hubArtKey(id: QuestionnaireId): QuestionnaireArtKey {
  return id === "meq30" ? "meq-hero" : "spsi-hero";
}

export function meqSubscaleArtKey(id: MeqSubscaleId): QuestionnaireArtKey {
  return `meq-${id}`;
}

export function spsiDomainArtKey(id: SpsiDomainId): QuestionnaireArtKey {
  return `spsi-${id}`;
}
