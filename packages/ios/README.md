# psy.cards iOS

Native SwiftUI app for iOS/iPadOS 26 with Liquid Glass. It shows the same
two-sided substance cards as the web (dose & timing / risks & safety), from
the same data, with the body dock for personalised doses.

## Requirements

- Xcode 26+ (iOS/iPadOS 26 SDK)
- [XcodeGen](https://github.com/yonaskolb/XcodeGen)

## Generate & build

From the repo root:

```bash
pnpm datapack
pnpm ios:generate
cd packages/ios
xcodebuild -scheme PsyCards -destination 'platform=iOS Simulator,name=iPhone 17 Pro' build
```

Open `PsyCards.xcodeproj` in Xcode after generating.

## Data pack

`pnpm datapack` (`packages/shared/scripts/build-datapack.mjs`) writes, per
locale, `Resources/DataPack/<locale>/{substances,combos,cards,meta}.json`,
the `<locale>.lproj/Localizable.strings` UI strings and the Phosphor icons
in `Resources/Assets.xcassets/Phosphor`. Card data mirrors the web's
`getCardData` and reuses the web's dose parser, so numbers match exactly.

UI strings keep named `{placeholders}` and are read through
`DataPackStore.t(_:_:)` from the selected locale's `.lproj`, so the in-app
language picker changes the whole UI, not only the data.

## App Store feature flags

Some modules may not pass App Review. Each can be left out of a build with
the `PSY_DISABLED_FEATURES` build setting in `project.yml` (names separated
by spaces, then `pnpm ios:generate`). Debug and Release contain everything;
the **PsyCards App Store** scheme archives the `AppStore` configuration,
which leaves out the modules marked ✕.

| Name | Module | Guideline | App Store |
|---|---|---|---|
| `personalDose` | "For you" doses, blood alcohol, body profile | 1.4.2, 5.1.3 | ✕ |
| `streetPrices` | The cart: prices and purity per country | 1.4.3 | ✕ |
| `tripReports` | Links to trip reports and dose.wiki | 1.4.3 | ✕ |
| `synthesisBooks` | Links to PiHKAL and TiHKAL | 1.4.3 | ✕ |
| `unreviewedContent` | Substances and combos awaiting peer review | 1.4.1 | ✕ |
| `doseAmounts` | All dose charts and dose advice (implies `personalDose`) | 1.4.2, 1.4.3 | |
| `lethalDose` | Lethal-to-usual dose ratios | 1.4.1 | |
| `subjectiveEffects` | Catalogue of subjective effects | 1.4.3 | |
| `reagentTests` | Reagent colours | 1.4.1 | |
| `comboNicknames` | "Candy flip" and other nicknames | 1.4.3 | |

- Emergency steps, risks, dangerous combinations and help services have no
  flag: they always ship.
- Disabled content is removed when the data pack is loaded
  (`Lib/FeatureFlags.swift`), so lists, search and deep links can't reach it.
  The JSON files themselves still contain it.
- Hand-written card texts are not filtered: MDMA's dose text still gives its
  mg/kg limit without `personalDose`, for example.
- There is no remote or hidden switch: guideline 2.5.19 forbids dormant
  features. The flags lower the risk of a rejection, they don't rule it out.
- To try a set in a Debug build, pass the launch argument
  `-psy.cards:disabledFeatures "streetPrices personalDose"`.

## Tests

```bash
xcodebuild test -scheme PsyCards -destination 'platform=iOS Simulator,name=iPhone 17 Pro'
```

- `PsyCardsTests`: data pack decoding (every locale), combo grouping,
  personal dose maths, label placement, body profile persistence.
- `PsyCardsUITests`: drives the card (personalise, flip by tap and swipe,
  compare sheet, details, wheel) and attaches a screenshot of each step to
  the result bundle (`xcrun xcresulttool export attachments`).

## Deep links

`psycards://<slug>` opens a card, mirroring `https://psy.cards/<slug>`
(also `psycards://<locale>/<slug>`, `psycards://combos`, `psycards://wheel`).
