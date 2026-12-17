# Instagram carousel videos

Turns a guide from the website into one HDR video per slide: 1080 × 1350 (4:5),
30 fps, HEVC Main 10, HLG, silent, made to loop.

```bash
pnpm --dir packages/social install      # once; not part of the workspace install
pnpm carousel chemsex                   # all slides and languages of the deck
pnpm carousel chemsex --lang de --slides ghb,survey
pnpm carousel chemsex --preview         # contact sheets in .work/sheets, no video
pnpm carousel chemsex --rebuild         # after changing the guide: build the website first
```

Videos land in `out/<guide>/<language>/01-cover.mp4` and so on. `ffmpeg` with
libx265 has to be installed.

## Adding a language or a guide

- **Language:** add it to `languages` and `copy` in `decks/<guide>.mjs`. The text
  comes from the guide page of that language.
- **Guide:** add `decks/<guide>.mjs`. Slides are the `data-guide-slide` sections of
  `/guides/<guide>`. A slide without its own scene in `src/page/scenes.js` gets the
  default one: molecule, effects, risks. Special layouts go in `src/page/reel.css`.

Instagram takes at most 20 videos per carousel; a longer deck is refused.

## Uploading and looking at them

The website shows the carousels the way Instagram would: a feed at
[/preview/instagram](https://psy.cards/preview/instagram), and a profile per
language at `/preview/instagram/de.psy.cards`. The page is
`packages/web/src/pages/preview/instagram`. Nothing links to it and search engines
are told not to list it, but anyone with the address can open it.

The videos are in a private R2 bucket, `psy-cards-social`, never in git:

```bash
pnpm carousel:upload chemsex            # live right away, no deploy needed
pnpm carousel:upload chemsex --local    # into a bucket on this computer, for
pnpm --filter @psy.cards/web build && pnpm --filter @psy.cards/web preview:cloudflare
```

An upload only sends files that changed, and adds a thumbnail for each. The caption
is the cover text of the guide.

Uploading needs access to the Cloudflare account of psy.cards. Sign in once per
computer, in `packages/social`, and choose that account:

```bash
pnpm exec wrangler auth create psy-cards
pnpm exec wrangler auth activate psy-cards .
```

## How it works

1. `src/guide.mjs` reads slides, icons and styles from the built page.
2. `src/compose.mjs` writes a [Hyperframes](https://github.com/heygen-com/hyperframes)
   composition with every slide twice, side by side: the picture, and the light
   (black apart from what glows). The text gets the largest size that fits; if
   something overlaps or leaves the frame even at the smallest, nothing renders.
3. Hyperframes renders lossless PNG frames.
4. `src/hdr-worker.mjs` adds the light to the picture and converts to HLG. Browsers
   render 8-bit SDR, so this is where the highlights come from: white stays at
   203 nits, light goes up to 1000. `src/config.mjs` has the levels.
