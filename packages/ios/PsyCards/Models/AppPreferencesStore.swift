import Foundation
import Observation

enum BrowseMode: String, Codable, CaseIterable, Sendable {
    case list
    case categories
    case wheel
}

enum ComboViewMode: String, Codable, Equatable, Sendable {
    case mostCommon
    case all
    case custom
}

/// Shared, persisted UI preferences synced across tabs (web `psy-show-unreviewed`,
/// `psy-combo-substances`, browse view mode, and combo category filters).
@Observable
@MainActor
final class AppPreferencesStore {
    private static let unreviewedKey = "psy.cards:showUnreviewed"
    private static let browseModeKey = "psy.cards:browseMode"
    private static let comboModeKey = "psy.cards:comboMode"
    private static let comboCustomKeysKey = "psy.cards:comboCustomKeys"
    private static let showMedicationKey = "psy.cards:showMedication"
    private static let completedTourKey = "psy.cards:hasCompletedTour"
    private static let forceShowTourKey = "psy.cards:showTour"
    private static let forceSkipTourKey = "psy.cards:skipTour"

    private let defaults: UserDefaults

    var showUnreviewed: Bool {
        didSet { defaults.set(showUnreviewed, forKey: Self.unreviewedKey) }
    }

    var browseMode: BrowseMode {
        didSet { defaults.set(browseMode.rawValue, forKey: Self.browseModeKey) }
    }

    var comboMode: ComboViewMode {
        didSet { defaults.set(comboMode.rawValue, forKey: Self.comboModeKey) }
    }

    var comboCustomKeys: [String] {
        didSet { defaults.set(comboCustomKeys, forKey: Self.comboCustomKeysKey) }
    }

    var showMedication: Bool {
        didSet { defaults.set(showMedication, forKey: Self.showMedicationKey) }
    }

    /// Categories explicitly hidden in the Combos matrix (session-level filter).
    var hiddenComboGroups: Set<String> = []

    /// Whether the user has completed or skipped the initial mini guided tour.
    var hasCompletedTour: Bool {
        didSet { defaults.set(hasCompletedTour, forKey: Self.completedTourKey) }
    }

    /// Live presentation state for the mini guided tour (initial launch or replay from Settings).
    var isShowingTour: Bool

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        if defaults.object(forKey: Self.unreviewedKey) != nil {
            self.showUnreviewed = defaults.bool(forKey: Self.unreviewedKey)
        } else {
            self.showUnreviewed = true
        }
        if let rawBrowse = defaults.string(forKey: Self.browseModeKey),
           let mode = BrowseMode(rawValue: rawBrowse) {
            self.browseMode = mode
        } else {
            // The card stacks, as on the web.
            self.browseMode = .categories
        }
        if let rawCombo = defaults.string(forKey: Self.comboModeKey),
           let mode = ComboViewMode(rawValue: rawCombo) {
            self.comboMode = mode
        } else {
            self.comboMode = .mostCommon
        }
        self.comboCustomKeys = defaults.stringArray(forKey: Self.comboCustomKeysKey) ?? []
        self.showMedication = defaults.bool(forKey: Self.showMedicationKey)

        let completed = defaults.bool(forKey: Self.completedTourKey)
        self.hasCompletedTour = completed
        let isUITest = ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil
        let forceShow = defaults.bool(forKey: Self.forceShowTourKey)
        let forceSkip = defaults.bool(forKey: Self.forceSkipTourKey)
        if forceShow {
            self.isShowingTour = true
        } else if forceSkip || isUITest {
            self.isShowingTour = false
        } else {
            self.isShowingTour = !completed
        }
    }

    func completeTour() {
        hasCompletedTour = true
        isShowingTour = false
    }

    func replayTour() {
        isShowingTour = true
    }

    func selectMostCommon() {
        comboMode = .mostCommon
        hiddenComboGroups.removeAll()
    }

    func selectAllCombos() {
        comboMode = .all
        hiddenComboGroups.removeAll()
    }

    /// Computes the ordered columns currently visible in the Combos matrix.
    func visibleComboColumns(from allColumns: [ComboColumn]) -> [ComboColumn] {
        let base: [ComboColumn]
        switch comboMode {
        case .mostCommon:
            base = allColumns.filter { $0.isCommon || (showMedication && $0.group == "antidepressant") }
        case .all:
            base = allColumns.filter { col in
                if col.group == "antidepressant" && !showMedication { return false }
                return true
            }
        case .custom:
            let set = Set(comboCustomKeys)
            base = allColumns.filter { set.contains($0.key) }
        }
        return base.filter { col in
            if !showUnreviewed && col.isUnreviewed { return false }
            if hiddenComboGroups.contains(col.group) { return false }
            if comboMode != .custom && col.group == "antidepressant" && !showMedication { return false }
            return true
        }
    }

    /// Hides a single substance from the Combos matrix, switching into custom mode if needed.
    func hideComboSubstance(_ key: String, allColumns: [ComboColumn]) {
        let current = visibleComboColumns(from: allColumns).map(\.key).filter { $0 != key }
        comboCustomKeys = current
        comboMode = .custom
    }

    /// Applies an explicit substance selection from the `+` picker.
    /// Automatically unblocks category/medication/unreviewed filters for any newly selected substance
    /// while keeping previously hidden substances hidden (matches web `combo-picker.ts`).
    func applyComboSelection(_ selectedKeys: Set<String>, allColumns: [ComboColumn]) {
        let ordered = allColumns.filter { selectedKeys.contains($0.key) }
        for col in ordered {
            if col.isUnreviewed && !showUnreviewed {
                showUnreviewed = true
            }
            if col.group == "antidepressant" && !showMedication {
                showMedication = true
            }
            if hiddenComboGroups.contains(col.group) {
                hiddenComboGroups.remove(col.group)
            }
        }
        if ordered.count == allColumns.count {
            comboMode = .all
            comboCustomKeys = ordered.map(\.key)
        } else {
            comboMode = .custom
            comboCustomKeys = ordered.map(\.key)
        }
    }

    func toggleComboGroup(_ group: String) {
        if hiddenComboGroups.contains(group) {
            hiddenComboGroups.remove(group)
        } else {
            hiddenComboGroups.insert(group)
        }
    }
}
