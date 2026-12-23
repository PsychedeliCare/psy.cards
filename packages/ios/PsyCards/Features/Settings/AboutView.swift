import SwiftUI

struct AboutView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(DataPackUpdater.self) private var updater
    @Environment(BodyProfileStore.self) private var profile
    @Environment(LocalInfoStore.self) private var localInfo
    @Environment(AppPreferencesStore.self) private var prefs
    @Environment(\.features) private var features

    @State private var weightText = ""
    @FocusState private var weightFocused: Bool

    var body: some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 10) {
                    PsyCardsBrandLabel(size: 34)
                    Text(store.t("meta.landingDescription"))
                        .foregroundStyle(PsyCardsColors.fgMute)
                }
                .padding(.vertical, 6)
                .listRowBackground(Color.clear)
            }

            Section {
                Picker(store.t("layout.language"), selection: Binding(get: { store.locale }, set: { store.setLocale($0) })) {
                    ForEach(store.supportedLocales.filter { !store.unreviewedLocales.contains($0) }, id: \.self) { locale in
                        Text(DataPackStore.localeLabel(locale)).tag(locale)
                    }
                    Section {
                        ForEach(store.supportedLocales.filter { store.unreviewedLocales.contains($0) }, id: \.self) { locale in
                            Text(DataPackStore.localeLabel(locale)).tag(locale)
                        }
                    } header: {
                        Text(store.t("layout.languageUnreviewed"))
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    } footer: {
                        Text(store.t("layout.languageUnreviewedHint"))
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
                .pickerStyle(.navigationLink)

                if features.isEnabled(.unreviewedContent) {
                    Toggle(isOn: Binding(get: { prefs.showUnreviewed }, set: { prefs.showUnreviewed = $0 })) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(store.t("categoryNav.unreviewed"))
                            Text(store.t("categoryNav.unreviewedTitle"))
                                .font(.caption)
                                .foregroundStyle(PsyCardsColors.fgMute)
                        }
                    }
                }

                Button {
                    prefs.replayTour()
                } label: {
                    HStack(spacing: 12) {
                        Label {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(store.t("tour.replay"))
                                    .foregroundStyle(PsyCardsColors.fg)
                                Text(store.t("tour.replayHint"))
                                    .font(.caption)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            }
                        } icon: {
                            Image(systemName: "sparkles.rectangle.stack.fill")
                                .foregroundStyle(PsyCardsColors.dissociative)
                        }
                        Spacer()
                        Image(systemName: "chevron.right")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(PsyCardsColors.fgMute)
                    }
                }
                .accessibilityIdentifier("replay-guided-tour")
            }

            dataPackSection

            countrySection

            if features.isEnabled(.personalDose) {
                bodySection
            }

            if let legend = store.combosPack?.legend {
                Section(store.t("legend.ariaLabel")) {
                    ForEach(legend) { item in
                        HStack(alignment: .top, spacing: 12) {
                            StatusIcon(name: item.icon, size: 16)
                                .foregroundStyle(PsyCardsColors.ink(onStatus: item.statusKey))
                                .frame(width: 28, height: 28)
                                .background(PsyCardsColors.status(item.statusKey), in: .rect(cornerRadius: 8, style: .continuous))
                            VStack(alignment: .leading, spacing: 3) {
                                Text(item.label)
                                    .font(.subheadline.weight(.semibold))
                                Text(item.definition)
                                    .font(.footnote)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            }
                        }
                        .accessibilityElement(children: .combine)
                    }
                    if features.isEnabled(.unreviewedContent) {
                        UnreviewedLegendRow()
                    }
                }
            }

            if let sources = store.cardsPack?.sources {
                Section(store.t("card.sources")) {
                    Link(destination: URL(string: "https://psy.cards/sources")!) {
                        HStack {
                            Text("psy.cards/sources")
                                .font(.subheadline.weight(.semibold))
                            Spacer()
                            PhIcon("arrow-up-right-bold", size: 12)
                                .foregroundStyle(PsyCardsColors.fgMute)
                        }
                    }
                    ForEach(sources.keys.sorted(), id: \.self) { id in
                        if let source = sources[id] {
                            SourceRow(source: source)
                                .padding(.vertical, 2)
                        }
                    }
                }
            }

            Section(store.t("acknowledgements.title")) {
                Text(store.meta?.about ?? "")
                    .font(.footnote)
                    .foregroundStyle(PsyCardsColors.fgMute)
                Link(destination: URL(string: "https://thedrugswheel.com")!) {
                    Text(store.t("acknowledgements.drugsWheelCredit", ["link": store.t("acknowledgements.drugsWheel")]))
                        .font(.footnote)
                }
                Link("TripSit", destination: URL(string: "https://tripsit.me")!)
                Link("PsychonautWiki", destination: URL(string: "https://psychonautwiki.org")!)
                Link("\(store.t("footer.contributeOn")) GitHub", destination: URL(string: "https://github.com/TripSit/drugs")!)
            }

            Section {
                Text(store.meta?.disclaimer ?? store.t("landing.disclaimer"))
                    .font(.caption)
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
        }
        .scrollContentBackground(.hidden)
        .scrollDismissesKeyboard(.interactively)
        .background {
            PsyCardsBackground()
        }
        .navigationTitle(store.t("categoryNav.settings"))
        .task {
            await updater.refreshLocalMetadata()
        }
        .onAppear(perform: syncWeightText)
        .onChange(of: profile.snapshot) { _, _ in
            if !weightFocused { syncWeightText() }
        }
    }

    private var dataPackSection: some View {
        Section {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: "checkmark.shield.fill")
                    .font(.title3)
                    .foregroundStyle(PsyCardsColors.psychedelic)
                    .padding(.top, 2)
                    .accessibilityHidden(true)

                VStack(alignment: .leading, spacing: 4) {
                    Text(store.t("datapack.offlineReadyTitle"))
                        .font(.subheadline.weight(.semibold))
                    Text(
                        store.t(
                            "datapack.offlineReadyBody",
                            [
                                "substances": "\(store.browseSubstances.filter { prefs.showUnreviewed || !$0.isUnreviewed }.count)",
                                "countries": "\(max(localInfo.countries.count, updater.activeManifest?.countryCount ?? 50))",
                            ]
                        )
                    )
                    .font(.footnote)
                    .foregroundStyle(PsyCardsColors.fgMute)

                    let dateText = updater.formattedActiveDate(locale: store.locale)
                    Text(
                        store.t(
                            updater.isUsingDownloadedOverlay ? "datapack.sourceUpdated" : "datapack.sourceBundled",
                            ["date": dateText]
                        )
                    )
                    .font(.caption.weight(.medium))
                    .foregroundStyle(updater.isUsingDownloadedOverlay ? PsyCardsColors.safe : PsyCardsColors.fgMute)
                    .padding(.top, 2)
                }
            }
            .padding(.vertical, 4)
            .accessibilityElement(children: .combine)

            Toggle(
                isOn: Binding(
                    get: { updater.autoCheckEnabled },
                    set: { updater.autoCheckEnabled = $0 }
                )
            ) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(store.t("datapack.autoCheckTitle"))
                    Text(store.t("datapack.autoCheckSubtitle"))
                        .font(.caption)
                        .foregroundStyle(PsyCardsColors.fgMute)
                }
            }

            if let statusLine = updaterStatusMessage {
                HStack(spacing: 8) {
                    if updater.isBusy {
                        ProgressView()
                            .controlSize(.small)
                    } else {
                        Image(systemName: updaterStatusSymbol)
                            .foregroundStyle(updaterStatusColor)
                            .accessibilityHidden(true)
                    }
                    Text(statusLine)
                        .font(.footnote)
                        .foregroundStyle(updaterStatusColor)
                }
            }

            if updater.hasPendingUpdate {
                Button {
                    Task {
                        await updater.downloadAndInstallUpdate(locale: store.locale) {
                            await store.reloadAll()
                            await localInfo.reload()
                        }
                    }
                } label: {
                    Label(store.t("datapack.downloadNow"), systemImage: "icloud.and.arrow.down.fill")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(PsyCardsColors.safe)
                }
                .disabled(updater.isBusy)
                .accessibilityIdentifier("datapack-download-now")
            } else {
                Button {
                    Task {
                        await updater.checkForUpdates(locale: store.locale)
                    }
                } label: {
                    Label(store.t("datapack.checkNow"), systemImage: "arrow.triangle.2.circlepath")
                }
                .disabled(updater.isBusy)
                .accessibilityIdentifier("datapack-check-updates")
            }

            if updater.isUsingDownloadedOverlay {
                Button(role: .destructive) {
                    Task {
                        await updater.resetToBundled {
                            await store.reloadAll()
                            await localInfo.reload()
                        }
                    }
                } label: {
                    Text(store.t("datapack.resetBundled"))
                }
                .disabled(updater.isBusy)
                .accessibilityIdentifier("datapack-reset-bundled")
            }
        } header: {
            Text(store.t("datapack.sectionTitle"))
        } footer: {
            Text(store.t("datapack.privacyFooter"))
        }
    }

    private var updaterStatusMessage: String? {
        switch updater.status {
        case .idle: nil
        case .checking: store.t("datapack.checking")
        case .downloading: store.t("datapack.downloading")
        case .upToDate(let date): store.t("datapack.upToDate", ["date": date])
        case .updateAvailable(let date): store.t("datapack.updateAvailable", ["date": date])
        case .updated(let date): store.t("datapack.updatedSuccess", ["date": date])
        case .offlineError: store.t("datapack.errorOffline")
        case .verifyError: store.t("datapack.errorVerify")
        case .resetDone: store.t("datapack.resetDone")
        }
    }

    private var updaterStatusSymbol: String {
        switch updater.status {
        case .upToDate, .updated, .resetDone: "checkmark.circle.fill"
        case .updateAvailable: "arrow.down.circle.fill"
        case .offlineError: "wifi.slash"
        case .verifyError: "exclamationmark.triangle.fill"
        case .idle, .checking, .downloading: "info.circle.fill"
        }
    }

    private var updaterStatusColor: Color {
        switch updater.status {
        case .upToDate, .updated, .resetDone: PsyCardsColors.psychedelic
        case .updateAvailable: PsyCardsColors.safe
        case .offlineError: PsyCardsColors.caution
        case .verifyError: PsyCardsColors.emergency
        case .idle, .checking, .downloading: PsyCardsColors.fgMute
        }
    }

    private var bodySection: some View {
        Section {
            Picker(store.t("body.sex"), selection: Binding(get: { profile.sex }, set: { profile.setSex($0) })) {
                Text("—").tag(BodyProfileStore.Sex?.none)
                Text(store.t("body.male")).tag(BodyProfileStore.Sex?.some(.male))
                Text(store.t("body.female")).tag(BodyProfileStore.Sex?.some(.female))
            }
            HStack(spacing: 8) {
                Text(store.t("body.weight"))
                Spacer()
                TextField("70", text: $weightText)
                    .focused($weightFocused)
                    .keyboardType(.decimalPad)
                    .multilineTextAlignment(.trailing)
                    .monospacedDigit()
                    .writingToolsBehavior(.disabled)
                    .frame(width: 64)
                    .onChange(of: weightText) { _, newValue in
                        let cleaned = newValue.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: ",", with: ".")
                        if cleaned.isEmpty {
                            profile.setDisplayWeight(nil)
                        } else if let val = Double(cleaned) {
                            profile.setDisplayWeight(val)
                        }
                    }
                    .accessibilityLabel(store.t("body.weight"))
                Text(profile.unit.rawValue)
                    .foregroundStyle(PsyCardsColors.fgMute)
                Stepper(store.t("body.weight")) {
                    weightFocused = false
                    profile.stepWeight(by: 1)
                    syncWeightText()
                } onDecrement: {
                    weightFocused = false
                    profile.stepWeight(by: -1)
                    syncWeightText()
                }
                .labelsHidden()
            }
            Picker(store.t("body.weight"), selection: Binding(get: { profile.unit }, set: { newUnit in
                profile.setUnit(newUnit)
                syncWeightText()
            })) {
                Text("kg").tag(BodyProfileStore.WeightUnit.kg)
                Text("lb").tag(BodyProfileStore.WeightUnit.lb)
            }
            .pickerStyle(.segmented)
            Toggle(store.t("body.saveHint"), isOn: Binding(get: { profile.remember }, set: { profile.setRemember($0) }))
            if !profile.isEmpty {
                Button(store.t("body.clear"), role: .destructive) {
                    weightFocused = false
                    profile.clear()
                    weightText = ""
                }
            }
        } header: {
            Text(store.t("body.title"))
        } footer: {
            Text(store.t("body.privacyDevice"))
        }
    }

    @ViewBuilder
    private var countrySection: some View {
        if !localInfo.countries.isEmpty {
            Section {
                Picker(selection: Binding(get: { localInfo.code }, set: { localInfo.setCountry($0) })) {
                    Text(store.t("country.choose")).tag(String?.none)
                    ForEach(localInfo.sortedCodes(locale: store.swiftLocale), id: \.self) { code in
                        Text("\(LocalInfoStore.flag(code))  \(localInfo.name(of: code, locale: store.swiftLocale))")
                            .tag(String?.some(code))
                    }
                } label: {
                    Label(store.t("country.title"), systemImage: "globe.europe.africa.fill")
                }
                .pickerStyle(.navigationLink)
                .accessibilityIdentifier("country-picker")
            } footer: {
                Text("\(store.t("country.hint")) \(store.t("country.privacy"))")
            }
        }
    }

    private func syncWeightText() {
        if let w = profile.displayWeight {
            weightText = "\(Int(w.rounded()))"
        } else {
            weightText = ""
        }
    }
}
