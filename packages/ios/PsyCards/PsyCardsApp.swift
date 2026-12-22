import SwiftUI

@main
struct PsyCardsApp: App {
    @State private var store = DataPackStore()
    @State private var updater = DataPackUpdater()
    @State private var bodyProfile = BodyProfileStore()
    @State private var localInfo = LocalInfoStore()
    @State private var preferences = AppPreferencesStore()

    var body: some Scene {
        WindowGroup {
            AppShell()
                .environment(store)
                .environment(updater)
                .environment(bodyProfile)
                .environment(localInfo)
                .environment(preferences)
                .environment(\.locale, store.swiftLocale)
                .preferredColorScheme(.dark)
                .task {
                    async let packLoad: Void = store.loadInitial()
                    async let localLoad: Void = localInfo.loadIfNeeded()
                    _ = await (packLoad, localLoad)
                    await updater.maybeAutoCheckOnLaunch(locale: store.locale)
                }
        }
    }
}
