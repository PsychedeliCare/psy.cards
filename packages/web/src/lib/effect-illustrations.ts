/**
 * Subtle minimalist line-art SVG illustrations for Subjective Experience cards.
 *
 * All artwork shares a 280 × 112 panoramic canvas and uses three semantic
 * stroke classes styled in substance-card.css:
 *   - `.fx-line`   primary monoline ink stroke
 *   - `.fx-accent` delicate accent stroke tinted with `--hue`
 *   - `.fx-ghost`  hairline dashed construction / echo lines
 *   - `.fx-dot`    small accent node dots
 */

export type IllustrationKey =
  | "geometry"
  | "geometry-network"
  | "eye-sharp"
  | "eye-blur"
  | "double-vision"
  | "tracers"
  | "drifting"
  | "prism-colour"
  | "brightness"
  | "depth-perspective"
  | "cubism"
  | "orbism"
  | "symmetrical-pattern"
  | "pattern-dissolve"
  | "recursion"
  | "landscape-portal"
  | "entities"
  | "machinescapes"
  | "pupil-dilated"
  | "pupil-constricted"
  | "sound-enhance"
  | "sound-distort"
  | "sound-dampen"
  | "tactile-sparks"
  | "tactile-numb"
  | "heartbeat"
  | "vessel-narrow"
  | "vessel-wide"
  | "breath"
  | "gravity-light"
  | "gravity-heavy"
  | "balance-spin"
  | "spark-energy"
  | "muscle-wave"
  | "stomach-spiral"
  | "droplet-flow"
  | "time-hourglass"
  | "thought-fast"
  | "thought-slow"
  | "thought-loop"
  | "thought-streams"
  | "thought-scatter"
  | "memory-archive"
  | "euphoria-bloom"
  | "anxiety-tangle"
  | "calm-horizon"
  | "dissociation-float"
  | "unity-web";

const ILLUSTRATIONS: Record<IllustrationKey, string> = {
  geometry: `
    <circle class="fx-ghost" cx="140" cy="56" r="46" />
    <circle class="fx-line" cx="140" cy="56" r="34" />
    <polygon class="fx-accent" points="140,14 176,35 176,77 140,98 104,77 104,35" />
    <polygon class="fx-line" points="140,22 169,73 111,73" />
    <polygon class="fx-line" points="140,90 169,39 111,39" />
    <path class="fx-ghost" d="M56 56h168M140 6v100" />
    <circle class="fx-dot" cx="140" cy="56" r="2.6" />
    <circle class="fx-dot" cx="140" cy="14" r="1.8" />
    <circle class="fx-dot" cx="140" cy="98" r="1.8" />
  `,
  "geometry-network": `
    <circle class="fx-ghost" cx="140" cy="56" r="44" />
    <circle class="fx-ghost" cx="140" cy="56" r="24" />
    <path class="fx-line" d="M78 34 118 28 140 56 168 26 204 40 186 78 140 56 96 82 78 34Z" />
    <path class="fx-accent" d="M118 28 168 26M140 56 140 16M96 82 140 94 186 78" />
    <circle class="fx-dot" cx="140" cy="56" r="3" />
    <circle class="fx-dot" cx="78" cy="34" r="2.2" />
    <circle class="fx-dot" cx="118" cy="28" r="2.2" />
    <circle class="fx-dot" cx="168" cy="26" r="2.2" />
    <circle class="fx-dot" cx="204" cy="40" r="2.2" />
    <circle class="fx-dot" cx="186" cy="78" r="2.2" />
    <circle class="fx-dot" cx="96" cy="82" r="2.2" />
    <circle class="fx-dot" cx="140" cy="94" r="2" />
  `,
  "eye-sharp": `
    <path class="fx-line" d="M58 56c24-28 52-38 82-38s58 10 82 38c-24 28-52 38-82 38s-58-10-82-38Z" />
    <circle class="fx-accent" cx="140" cy="56" r="22" />
    <circle class="fx-line" cx="140" cy="56" r="9" />
    <circle class="fx-dot" cx="140" cy="56" r="2.4" />
    <path class="fx-ghost" d="M140 8v16M140 88v16M38 56h18M224 56h18M112 28l6 6M168 28l-6 6M112 84l6-6M168 84l-6-6" />
  `,
  "eye-blur": `
    <path class="fx-ghost" d="M52 56c26-30 56-40 88-40s62 10 88 40c-26 30-56 40-88 40s-62-10-88-40Z" />
    <path class="fx-line" d="M64 56c22-24 48-32 76-32s54 8 76 32c-22 24-48 32-76 32s-54-8-76-32Z" />
    <circle class="fx-ghost" cx="140" cy="56" r="24" />
    <circle class="fx-accent" cx="140" cy="56" r="14" />
    <path class="fx-ghost" d="M98 40c14-8 28-10 42-10M182 72c-14 8-28 10-42 10" />
  `,
  "double-vision": `
    <g transform="translate(-14, -3)">
      <circle class="fx-ghost" cx="140" cy="56" r="28" />
      <polygon class="fx-ghost" points="140,34 159,68 121,68" />
    </g>
    <g transform="translate(14, 3)">
      <circle class="fx-line" cx="140" cy="56" r="28" />
      <polygon class="fx-accent" points="140,34 159,68 121,68" />
    </g>
    <path class="fx-ghost" d="M54 56h42M184 56h42" />
  `,
  tracers: `
    <path class="fx-ghost" d="M52 78C90 30 144 26 218 46" />
    <circle class="fx-ghost" cx="72" cy="64" r="11" />
    <circle class="fx-ghost" cx="102" cy="48" r="12.5" />
    <circle class="fx-line" cx="136" cy="41" r="14" />
    <circle class="fx-line" cx="172" cy="41" r="15.5" />
    <circle class="fx-accent" cx="208" cy="47" r="17" />
    <circle class="fx-dot" cx="208" cy="47" r="2.8" />
  `,
  drifting: `
    <path class="fx-ghost" d="M36 26c34-10 66 12 104 2s70-12 104 0" />
    <path class="fx-line" d="M36 42c36-14 68 16 104 0s68-16 104 2" />
    <path class="fx-accent" d="M36 58c38-18 68 20 104-2s66-18 104 4" />
    <path class="fx-line" d="M36 74c36-14 68 16 104 0s68-16 104 2" />
    <path class="fx-ghost" d="M36 90c34-10 66 12 104 2s70-12 104 0" />
  `,
  "prism-colour": `
    <path class="fx-line" d="M40 62 118 52" />
    <polygon class="fx-line" points="140,18 178,86 102,86" />
    <path class="fx-accent" d="M161 54 236 34" />
    <path class="fx-line" d="M166 62 240 56" />
    <path class="fx-ghost" d="M170 70 234 78" />
    <circle class="fx-dot" cx="118" cy="52" r="2.2" />
    <circle class="fx-dot" cx="161" cy="54" r="2.2" />
  `,
  brightness: `
    <path class="fx-line" d="M44 82h192" />
    <path class="fx-accent" d="M108 82a32 32 0 0 1 64 0" />
    <circle class="fx-ghost" cx="140" cy="82" r="46" stroke-dasharray="3 4" />
    <path class="fx-line" d="M140 16v18M94 34l12 12M186 34l-12 12M70 62l16 6M210 62l-16 6" />
    <circle class="fx-dot" cx="140" cy="50" r="2.2" />
  `,
  "depth-perspective": `
    <path class="fx-ghost" d="M36 56h208" />
    <path class="fx-line" d="M140 56 44 16M140 56 236 16M140 56 44 96M140 56 236 96" />
    <rect class="fx-accent" x="112" y="40" width="56" height="32" rx="1" />
    <rect class="fx-line" x="88" y="28" width="104" height="56" rx="1" />
    <circle class="fx-dot" cx="140" cy="56" r="2.6" />
  `,
  cubism: `
    <path class="fx-line" d="M112 28 140 14 168 28v32l-28 14-28-14V28Z" />
    <path class="fx-line" d="M112 28 140 42 168 28M140 42v32" />
    <path class="fx-accent" d="M84 52 112 38 140 52v32l-28 14-28-14V52Z" />
    <path class="fx-ghost" d="M140 52 168 38 196 52v32l-28 14-28-14V52Z" />
    <path class="fx-accent" d="M84 52 112 66 140 52M112 66v32" />
  `,
  orbism: `
    <circle class="fx-line" cx="140" cy="56" r="36" />
    <ellipse class="fx-accent" cx="140" cy="56" rx="36" ry="13" />
    <ellipse class="fx-ghost" cx="140" cy="56" rx="15" ry="36" />
    <circle class="fx-line" cx="90" cy="48" r="16" />
    <ellipse class="fx-ghost" cx="90" cy="48" rx="16" ry="6" />
    <circle class="fx-accent" cx="192" cy="64" r="14" />
    <ellipse class="fx-ghost" cx="192" cy="64" rx="14" ry="5" />
  `,
  "symmetrical-pattern": `
    <path class="fx-ghost" d="M140 10v92" />
    <path class="fx-line" d="M140 20 172 56 140 92 108 56Z" />
    <path class="fx-accent" d="M140 20c24 8 44 20 56 36-12 16-32 28-56 36-24-8-44-20-56-36 12-16 32-28 56-36Z" />
    <path class="fx-line" d="M84 56c-14-12-24-12-34 0 10 12 20 12 34 0ZM196 56c14-12 24-12 34 0-10 12-20 12-34 0Z" />
    <circle class="fx-dot" cx="140" cy="56" r="2.6" />
  `,
  "pattern-dissolve": `
    <path class="fx-line" d="M56 30h24v24H56zM80 30h24v24H80zM56 54h24v24H56zM80 54h24v24H80z" />
    <path class="fx-accent" d="M116 32h22v20h-22zM122 58h20v22h-20z" />
    <path class="fx-ghost" d="M156 26l18 4-4 18M162 64l16-6 6 16M196 38l14 8M204 72l12-6M224 52l8 4" />
    <circle class="fx-dot" cx="196" cy="38" r="2" />
    <circle class="fx-dot" cx="216" cy="66" r="1.8" />
  `,
  recursion: `
    <rect class="fx-line" x="88" y="16" width="104" height="80" rx="4" />
    <rect class="fx-line" x="103" y="27" width="74" height="58" rx="3" transform="rotate(6 140 56)" />
    <rect class="fx-accent" x="116" y="36" width="48" height="40" rx="2" transform="rotate(12 140 56)" />
    <rect class="fx-line" x="126" y="44" width="28" height="24" rx="1.5" transform="rotate(18 140 56)" />
    <rect class="fx-ghost" x="133" y="50" width="14" height="12" rx="1" transform="rotate(24 140 56)" />
    <circle class="fx-dot" cx="140" cy="56" r="2" />
  `,
  "landscape-portal": `
    <path class="fx-line" d="M96 96V48a44 44 0 0 1 88 0v48" />
    <path class="fx-ghost" d="M84 96h112" />
    <path class="fx-accent" d="M96 74l24-22 18 16 16-14 30 22" />
    <path class="fx-line" d="M140 96c-4-10 4-14 10-20" />
    <circle class="fx-accent" cx="158" cy="34" r="7" />
    <path class="fx-ghost" d="M114 36h14M106 44h10" />
  `,
  entities: `
    <circle class="fx-ghost" cx="140" cy="46" r="34" />
    <path class="fx-accent" d="M140 18c13 0 22 10 22 24 0 13-9 24-22 24s-22-11-22-24c0-14 9-24 22-24Z" />
    <path class="fx-line" d="M96 98c4-18 22-28 44-28s40 10 44 28" />
    <path class="fx-ghost" d="M126 42c4-2 8-2 12 0M142 42c4-2 8-2 12 0" />
    <path class="fx-line" d="M68 48c10-16 20-24 32-28M212 48c-10-16-20-24-32-28" />
    <circle class="fx-dot" cx="140" cy="34" r="2.2" />
  `,
  machinescapes: `
    <circle class="fx-line" cx="116" cy="56" r="24" />
    <circle class="fx-accent" cx="116" cy="56" r="10" />
    <circle class="fx-accent" cx="168" cy="48" r="18" />
    <circle class="fx-line" cx="168" cy="48" r="7" />
    <circle class="fx-ghost" cx="154" cy="82" r="12" />
    <path class="fx-line" d="M116 26v6M116 80v6M86 56h6M140 56h6M95 35l4 4M133 73l4 4M137 35l-4 4M99 73l-4 4" />
    <path class="fx-ghost" d="M52 56h34M192 48h36M168 24v6M168 66v6" />
    <circle class="fx-dot" cx="116" cy="56" r="2.4" />
    <circle class="fx-dot" cx="168" cy="48" r="2.2" />
  `,
  "pupil-dilated": `
    <path class="fx-line" d="M62 56c22-26 48-36 78-36s56 10 78 36c-22 26-48 36-78 36s-56-10-78-36Z" />
    <circle class="fx-line" cx="140" cy="56" r="25" />
    <circle class="fx-accent" cx="140" cy="56" r="19" />
    <circle class="fx-ghost" cx="140" cy="56" r="14" />
    <circle class="fx-dot" cx="133" cy="49" r="2.4" />
  `,
  "pupil-constricted": `
    <path class="fx-line" d="M62 56c22-26 48-36 78-36s56 10 78 36c-22 26-48 36-78 36s-56-10-78-36Z" />
    <circle class="fx-line" cx="140" cy="56" r="25" />
    <path class="fx-ghost" d="M140 31v18M140 63v18M115 56h18M147 56h18M122 38l12 12M146 62l12 12M158 38l-12 12M134 62l-12 12" />
    <circle class="fx-accent" cx="140" cy="56" r="5" />
    <circle class="fx-dot" cx="140" cy="56" r="2" />
  `,
  "sound-enhance": `
    <path class="fx-ghost" d="M40 56h200" />
    <path class="fx-line" d="M44 56c12-26 24-26 36 0s24 26 36 0 24-34 36 0 24 34 36 0 24-22 36 0" />
    <path class="fx-accent" d="M68 56c14-38 28-38 42 0s28 38 42 0 28-38 42 0" />
    <circle class="fx-dot" cx="140" cy="56" r="2.5" />
  `,
  "sound-distort": `
    <path class="fx-ghost" d="M40 56h200" />
    <path class="fx-line" d="M44 56c10-18 16 12 26-22s18 52 28-14 14-26 24 24 18-48 30-6 14 34 26-16 18 26 28-8 14 16 26 2" />
    <path class="fx-accent" d="M64 56c16-30 22 36 38-20s24 40 42-12 22 32 40-10 18 22 32 2" />
  `,
  "sound-dampen": `
    <path class="fx-ghost" d="M40 56h200" />
    <path class="fx-accent" d="M44 56c10-34 20-34 30 0s20 28 30 0 20-20 30 0 20 12 30 0 20-6 30 0 20 2 36 0" />
    <circle class="fx-dot" cx="230" cy="56" r="2.2" />
  `,
  "tactile-sparks": `
    <circle class="fx-ghost" cx="140" cy="58" r="42" />
    <circle class="fx-line" cx="140" cy="58" r="26" />
    <circle class="fx-accent" cx="140" cy="58" r="12" />
    <circle class="fx-dot" cx="140" cy="58" r="2.8" />
    <path class="fx-accent" d="M84 36l8 5M196 36l-8 5M78 72l10-3M202 72l-10-3M140 10v10M140 94v8" />
  `,
  "tactile-numb": `
    <circle class="fx-ghost" cx="140" cy="56" r="36" />
    <circle class="fx-ghost" cx="140" cy="56" r="22" />
    <path class="fx-line" d="M122 56h36M140 38v36" />
    <path class="fx-accent" d="M72 56h24M184 56h24" />
  `,
  heartbeat: `
    <path class="fx-ghost" d="M36 62h208" />
    <path class="fx-accent" d="M38 62h54l10-12 10 26 14-50 14 66 12-40 10 10h80" />
    <circle class="fx-dot" cx="126" cy="26" r="2.6" />
    <circle class="fx-dot" cx="140" cy="92" r="2.2" />
  `,
  "vessel-narrow": `
    <path class="fx-line" d="M40 24c48 4 68 22 100 22s52-18 100-22" />
    <path class="fx-line" d="M40 88c48-4 68-22 100-22s52 18 100 22" />
    <path class="fx-accent" d="M56 56h168" />
    <path class="fx-ghost" d="M140 16v22M134 32l6 6 6-6M140 96V74M134 80l6-6 6 6" />
    <circle class="fx-dot" cx="140" cy="56" r="2.4" />
  `,
  "vessel-wide": `
    <path class="fx-line" d="M40 38c46-2 68-18 100-18s54 16 100 18" />
    <path class="fx-line" d="M40 74c46 2 68 18 100 18s54-16 100-18" />
    <path class="fx-accent" d="M56 48c44-4 124-4 168 0M56 64c44 4 124 4 168 0" />
    <path class="fx-ghost" d="M140 44V26M134 32l6-6 6 6M140 68v18M134 80l6 6 6-6" />
  `,
  breath: `
    <path class="fx-line" d="M140 18v34" />
    <path class="fx-line" d="M132 38c-22 2-38 20-38 40 0 10 8 16 18 16 12 0 20-8 20-20V38Z" />
    <path class="fx-line" d="M148 38c22 2 38 20 38 40 0 10-8 16-18 16-12 0-20-8-20-20V38Z" />
    <path class="fx-accent" d="M44 64c22-14 44-14 66 0M170 64c22-14 44-14 66 0" />
    <circle class="fx-dot" cx="140" cy="18" r="2.2" />
  `,
  "gravity-light": `
    <path class="fx-ghost" d="M48 88c54-6 130-6 184 0" />
    <path class="fx-ghost" d="M68 96c44-4 100-4 144 0" />
    <circle class="fx-accent" cx="140" cy="36" r="18" />
    <path class="fx-line" d="M140 62v20M134 68l6-6 6 6M108 56v14M172 56v14" />
    <circle class="fx-dot" cx="140" cy="36" r="2.4" />
  `,
  "gravity-heavy": `
    <path class="fx-line" d="M44 58c42 0 60 32 96 32s54-32 96-32" />
    <path class="fx-ghost" d="M44 68c42 0 64 28 96 28s54-28 96-28" />
    <circle class="fx-accent" cx="140" cy="56" r="20" />
    <path class="fx-line" d="M140 16v16M134 26l6 6 6-6" />
    <circle class="fx-dot" cx="140" cy="56" r="3" />
  `,
  "balance-spin": `
    <ellipse class="fx-line" cx="140" cy="56" rx="44" ry="18" transform="rotate(-18 140 56)" />
    <ellipse class="fx-accent" cx="140" cy="56" rx="44" ry="18" transform="rotate(24 140 56)" />
    <circle class="fx-ghost" cx="140" cy="56" r="34" />
    <path class="fx-line" d="M140 14v84" />
    <circle class="fx-dot" cx="140" cy="56" r="3" />
  `,
  "spark-energy": `
    <path class="fx-accent" d="M148 16 116 58h24l-8 38 36-46h-24l4-34Z" />
    <path class="fx-ghost" d="M90 36l14 6M190 36l-14 6M82 68l16-4M198 68l-16-4M106 90l10-8M174 90l-10-8" />
    <circle class="fx-dot" cx="148" cy="16" r="2.2" />
    <circle class="fx-dot" cx="132" cy="96" r="2.2" />
  `,
  "muscle-wave": `
    <path class="fx-ghost" d="M40 56h200" />
    <path class="fx-accent" d="M44 56h28l8-22 10 44 10-44 10 44 10-32 8 20 8-10h100" />
    <circle class="fx-dot" cx="100" cy="34" r="2.2" />
  `,
  "stomach-spiral": `
    <path class="fx-accent" d="M140 56c0-6 6-10 12-8 9 3 12 14 7 22-7 11-22 13-33 6-14-9-16-28-7-41 11-16 34-19 50-7 18 13 21 38 8 56" />
    <circle class="fx-ghost" cx="140" cy="56" r="44" />
    <circle class="fx-dot" cx="140" cy="56" r="2.4" />
  `,
  "droplet-flow": `
    <path class="fx-accent" d="M140 18c16 24 24 38 24 50a24 24 0 0 1-48 0c0-12 8-26 24-50Z" />
    <path class="fx-line" d="M132 68a10 10 0 0 0 10 10" />
    <ellipse class="fx-ghost" cx="140" cy="94" rx="52" ry="8" />
    <ellipse class="fx-ghost" cx="140" cy="94" rx="30" ry="4.5" />
    <circle class="fx-dot" cx="140" cy="18" r="2" />
  `,
  "time-hourglass": `
    <path class="fx-line" d="M108 18h64M108 94h64" />
    <path class="fx-line" d="M114 18c0 22 26 28 26 38s-26 16-26 38M166 18c0 22-26 28-26 38s26 16 26 38" />
    <path class="fx-accent" d="M140 56v24M124 88h32" />
    <ellipse class="fx-ghost" cx="140" cy="56" rx="58" ry="22" transform="rotate(-12 140 56)" />
    <circle class="fx-dot" cx="140" cy="56" r="2.4" />
    <circle class="fx-dot" cx="195" cy="44" r="2" />
  `,
  "thought-fast": `
    <path class="fx-ghost" d="M44 26c48 0 84 18 138 26" />
    <path class="fx-line" d="M44 42c54 0 92 10 148 14" />
    <path class="fx-accent" d="M44 56h166" />
    <path class="fx-line" d="M44 70c54 0 92-10 148-14" />
    <path class="fx-ghost" d="M44 86c48 0 84-18 138-26" />
    <path class="fx-accent" d="M198 46l14 10-14 10" />
    <circle class="fx-dot" cx="212" cy="56" r="2.8" />
  `,
  "thought-slow": `
    <path class="fx-ghost" d="M44 56h192" />
    <path class="fx-accent" d="M44 56c48-34 144 34 192 0" />
    <path class="fx-line" d="M44 56c48-18 144 18 192 0" />
    <circle class="fx-dot" cx="92" cy="44" r="2.2" />
    <circle class="fx-dot" cx="188" cy="68" r="2.2" />
  `,
  "thought-loop": `
    <path class="fx-accent" d="M140 56c-16-24-48-24-48 0s32 24 48 0 48-24 48 0-32 24-48 0Z" />
    <path class="fx-ghost" d="M140 56c-22-34-64-34-64 0s42 34 64 0 64-34 64 0-42 34-64 0Z" />
    <path class="fx-line" d="M108 35l8 2-4 7M172 77l-8-2 4-7" />
    <circle class="fx-dot" cx="140" cy="56" r="2.6" />
  `,
  "thought-streams": `
    <path class="fx-line" d="M42 34c42 0 56 22 98 22s56-22 98-22" />
    <path class="fx-accent" d="M42 56c42-18 56 18 98 0s56-18 98 0" />
    <path class="fx-line" d="M42 78c42 0 56-22 98-22s56 22 98 22" />
    <circle class="fx-dot" cx="140" cy="56" r="2.8" />
    <circle class="fx-dot" cx="84" cy="45" r="2" />
    <circle class="fx-dot" cx="196" cy="67" r="2" />
  `,
  "thought-scatter": `
    <path class="fx-line" d="M44 46h46M44 56h54M44 66h40" />
    <path class="fx-accent" d="M114 44c16-14 28-10 42-2M120 62c18 14 34 10 50-4" />
    <path class="fx-ghost" d="M172 32l24-8M180 56l28 4M168 80l26 8M210 40l18-6M214 70l16 10" />
    <circle class="fx-dot" cx="156" cy="42" r="2.2" />
    <circle class="fx-dot" cx="170" cy="58" r="2.2" />
    <circle class="fx-dot" cx="196" cy="24" r="1.8" />
  `,
  "memory-archive": `
    <rect class="fx-ghost" x="88" y="20" width="68" height="58" rx="6" />
    <rect class="fx-line" x="106" y="28" width="68" height="58" rx="6" />
    <rect class="fx-accent" x="124" y="36" width="68" height="58" rx="6" />
    <path class="fx-ghost" d="M136 52h44M136 64h36M136 76h24" />
    <circle class="fx-dot" cx="136" cy="52" r="1.8" />
  `,
  "euphoria-bloom": `
    <circle class="fx-ghost" cx="140" cy="56" r="42" />
    <path class="fx-accent" d="M140 20c10 14 10 26 0 36-10-10-10-22 0-36ZM140 92c10-14 10-26 0-36-10 10-10 22 0 36ZM104 56c14-10 26-10 36 0-10 10-22 10-36 0ZM176 56c-14-10-26-10-36 0 10 10 22 10 36 0Z" />
    <path class="fx-line" d="M114 30c16 4 24 12 26 26-14-2-22-10-26-26ZM166 30c-16 4-24 12-26 26 14-2 22-10 26-26ZM114 82c16-4 24-12 26-26-14 2-22 10-26 26ZM166 82c-16-4-24-12-26-26 14 2 22 10 26 26Z" />
    <circle class="fx-dot" cx="140" cy="56" r="3" />
  `,
  "anxiety-tangle": `
    <circle class="fx-ghost" cx="140" cy="56" r="42" />
    <path class="fx-accent" d="M116 56c4-22 34-26 40-8 6 16-24 30-36 14-12-16 14-38 36-26 20 12 8 44-16 42-22-2-26-30-6-36 18-6 28 16 12 24" />
    <path class="fx-line" d="M84 42l10 6M196 42l-10 6M84 70l10-6M196 70l-10-6" />
  `,
  "calm-horizon": `
    <path class="fx-line" d="M44 64h192" />
    <circle class="fx-accent" cx="140" cy="46" r="16" />
    <path class="fx-ghost" d="M86 74h108M104 83h72M120 92h40" />
    <circle class="fx-dot" cx="140" cy="46" r="2.2" />
  `,
  "dissociation-float": `
    <circle class="fx-ghost" cx="122" cy="56" r="28" />
    <path class="fx-ghost" d="M100 94c4-14 12-20 22-20s18 6 22 20" />
    <circle class="fx-accent" cx="158" cy="44" r="24" />
    <path class="fx-line" d="M132 52l14-6" />
    <circle class="fx-dot" cx="158" cy="44" r="2.6" />
    <circle class="fx-dot" cx="122" cy="56" r="2" />
  `,
  "unity-web": `
    <circle class="fx-line" cx="120" cy="56" r="32" />
    <circle class="fx-line" cx="160" cy="56" r="32" />
    <circle class="fx-accent" cx="140" cy="36" r="24" />
    <circle class="fx-accent" cx="140" cy="76" r="24" />
    <circle class="fx-ghost" cx="140" cy="56" r="46" />
    <circle class="fx-dot" cx="140" cy="56" r="3" />
  `,
};

/** Maps every subjective effect slug to its curated line-style illustration. */
const EFFECT_TO_ILLUSTRATION: Record<string, IllustrationKey> = {
  // Visual
  "8a-geometry-exposure-to-semantic-concept-network": "geometry-network",
  "8b-geometry-exposure-to-inner-mechanics-of-consciousness": "geometry-network",
  "acuity-enhancement": "eye-sharp",
  "acuity-suppression": "eye-blur",
  "after-images": "double-vision",
  "autonomous-entities": "entities",
  "brightness-alteration": "brightness",
  "colour-enhancement": "prism-colour",
  "colour-replacement": "prism-colour",
  "colour-shifting": "prism-colour",
  "depth-perception-distortions": "depth-perspective",
  "double-vision": "double-vision",
  drifting: "drifting",
  "environmental-cubism": "cubism",
  "environmental-orbism": "orbism",
  "external-hallucinations": "landscape-portal",
  "frame-rate-suppression": "tracers",
  geometry: "geometry",
  "internal-hallucinations": "landscape-portal",
  magnification: "eye-sharp",
  "pattern-recognition-enhancement": "symmetrical-pattern",
  "pattern-recognition-suppression": "pattern-dissolve",
  "perspective-alterations": "depth-perspective",
  "perspective-distortions": "depth-perspective",
  recursion: "recursion",
  "scenery-slicing": "drifting",
  "settings-sceneries-and-landscapes": "landscape-portal",
  "symmetrical-texture-repetition": "symmetrical-pattern",
  tracers: "tracers",
  transformations: "drifting",
  "visual-sliding": "tracers",

  // Auditory
  "auditory-distortion": "sound-distort",
  "auditory-enhancement": "sound-enhance",
  "auditory-hallucinations": "sound-distort",
  "auditory-suppression": "sound-dampen",

  // Tactile
  "spontaneous-tactile-sensations": "tactile-sparks",
  "tactile-enhancement": "tactile-sparks",
  "tactile-suppression": "tactile-numb",

  // Disconnective
  "consciousness-disconnection": "dissociation-float",
  depersonalization: "dissociation-float",
  derealization: "dissociation-float",
  "tactile-disconnection": "tactile-numb",
  "visual-disconnection": "eye-blur",

  // Transpersonal & Multisensory
  "exposure-to-inner-mechanics-of-consciousness": "geometry-network",
  "feelings-of-eternalism": "time-hourglass",
  "feelings-of-interdependent-opposites": "unity-web",
  "feelings-of-predeterminism": "time-hourglass",
  "feelings-of-self-design": "unity-web",
  "spirituality-enhancement": "unity-web",
  "unity-and-interconnectedness": "unity-web",
  machinescapes: "machinescapes",
  "scenarios-and-plots": "landscape-portal",
  synaesthesia: "unity-web",
  psychosis: "thought-scatter",

  // Cognitive
  amnesia: "memory-archive",
  "analysis-enhancement": "thought-streams",
  "analysis-suppression": "thought-scatter",
  anxiety: "anxiety-tangle",
  "anxiety-suppression": "calm-horizon",
  "cognitive-euphoria": "euphoria-bloom",
  "cognitive-fatigue": "thought-slow",
  "compulsive-redosing": "thought-loop",
  "conceptual-thinking": "geometry-network",
  "creativity-enhancement": "euphoria-bloom",
  "creativity-suppression": "thought-scatter",
  "deja-vu": "thought-loop",
  delusions: "thought-scatter",
  depression: "anxiety-tangle",
  disinhibition: "dissociation-float",
  "dream-suppression": "memory-archive",
  "ego-inflation": "dissociation-float",
  "emotion-enhancement": "euphoria-bloom",
  "empathy-love-and-sociability-enhancement": "euphoria-bloom",
  "enhancement-and-suppression-cycles": "sound-distort",
  "feelings-of-impending-doom": "anxiety-tangle",
  "focus-enhancement": "thought-fast",
  "immersion-enhancement": "unity-web",
  "increased-libido": "euphoria-bloom",
  "information-processing-suppression": "thought-slow",
  irritability: "anxiety-tangle",
  "language-suppression": "thought-slow",
  laughter: "euphoria-bloom",
  mania: "thought-fast",
  "memory-enhancement": "memory-archive",
  "memory-suppression": "memory-archive",
  mindfulness: "calm-horizon",
  "motivation-enhancement": "spark-energy",
  "multiple-thought-streams": "thought-streams",
  "novelty-enhancement": "euphoria-bloom",
  paranoia: "anxiety-tangle",
  "personal-bias-suppression": "calm-horizon",
  "personal-meaning-enhancement": "euphoria-bloom",
  "personality-regression": "dissociation-float",
  rejuvenation: "spark-energy",
  "simultaneous-emotions": "euphoria-bloom",
  "subconscious-communication": "entities",
  "suggestibility-enhancement": "dissociation-float",
  "thought-acceleration": "thought-fast",
  "thought-connectivity": "thought-streams",
  "thought-deceleration": "thought-slow",
  "thought-disorganization": "thought-scatter",
  "thought-loops": "thought-loop",
  "thought-organization": "thought-streams",
  "time-distortion": "time-hourglass",
  wakefulness: "spark-energy",

  // Physical
  "abnormal-heartbeat": "heartbeat",
  "appetite-enhancement": "stomach-spiral",
  "appetite-suppression": "stomach-spiral",
  "bodily-control-enhancement": "balance-spin",
  bronchodilation: "vessel-wide",
  "changes-in-felt-bodily-form": "gravity-light",
  "changes-in-gravity": "gravity-light",
  constipation: "stomach-spiral",
  "cough-suppression": "breath",
  dehydration: "droplet-flow",
  "difficulty-urinating": "droplet-flow",
  dizziness: "balance-spin",
  "excessive-yawning": "breath",
  "frequent-urination": "droplet-flow",
  headaches: "anxiety-tangle",
  "increased-blood-pressure": "heartbeat",
  "increased-heart-rate": "heartbeat",
  "increased-perspiration": "droplet-flow",
  itchiness: "tactile-sparks",
  "motor-control-loss": "balance-spin",
  "muscle-relaxation": "gravity-heavy",
  "muscle-spasms": "muscle-wave",
  nausea: "stomach-spiral",
  "nausea-suppression": "stomach-spiral",
  "pain-relief": "tactile-numb",
  "perception-of-decreased-weight": "gravity-light",
  "perception-of-increased-weight": "gravity-heavy",
  "physical-autonomy": "balance-spin",
  "physical-euphoria": "euphoria-bloom",
  "pupil-constriction": "pupil-constricted",
  "pupil-dilation": "pupil-dilated",
  "respiratory-depression": "breath",
  "runny-nose": "droplet-flow",
  salivation: "droplet-flow",
  sedation: "gravity-heavy",
  "seizure-suppression": "muscle-wave",
  stimulation: "spark-energy",
  "teeth-grinding": "muscle-wave",
  "temperature-regulation-suppression": "droplet-flow",
  "temporary-erectile-dysfunction": "vessel-narrow",
  vasoconstriction: "vessel-narrow",
  vasodilation: "vessel-wide",
};

const CATEGORY_FALLBACK: Record<string, IllustrationKey> = {
  visual: "geometry",
  auditory: "sound-enhance",
  tactile: "tactile-sparks",
  disconnective: "dissociation-float",
  transpersonal: "unity-web",
  multisensory: "unity-web",
  cognitive: "thought-streams",
  physical: "heartbeat",
};

export function getEffectIllustrationKey(effectId: string, category?: string): IllustrationKey {
  return EFFECT_TO_ILLUSTRATION[effectId] ?? (category ? CATEGORY_FALLBACK[category] : undefined) ?? "geometry";
}

export function renderEffectIllustrationSvg(effectId: string, category?: string): string {
  const key = getEffectIllustrationKey(effectId, category);
  const body = ILLUSTRATIONS[key] ?? ILLUSTRATIONS.geometry;
  return `<svg class="psy-fx-art__svg" viewBox="0 0 280 112" fill="none" aria-hidden="true" focusable="false">${body}</svg>`;
}
