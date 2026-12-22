import CryptoKit
import Foundation
import Observation

/// Manages SHA-256-verified over-the-air (OTA) JSON DataPack updates from
/// `https://psy.cards/datapack/manifest.json` while keeping the bundled
/// DataPack as an unbreakable 100% offline baseline.
///
/// Compliance guarantees:
/// - Pure static JSON content updates only (App Store Guideline 2.5.2).
/// - Build-time `FeatureFlags` stripping still runs on every decoded pack
///   (App Store Guideline 2.5.19 — no dormant features can be unlocked remotely).
/// - Uses an ephemeral, cookie-free `URLSession` sending zero identifiers.
/// - Overlay directory is excluded from iCloud backup (`isExcludedFromBackup = true`).
@Observable
@MainActor
final class DataPackUpdater {
    nonisolated static let supportedSchemaVersion = 2
    nonisolated static let defaultBaseURL = URL(string: "https://psy.cards")!
    nonisolated static let manifestEndpoint = "/datapack/manifest.json"

    private static let autoCheckKey = "psy.cards:autoCheckDataUpdates"
    private static let lastAutoCheckKey = "psy.cards:lastDataUpdateCheck"
    private static let autoCheckInterval: TimeInterval = 24 * 60 * 60

    enum Status: Equatable, Sendable {
        case idle
        case checking
        case updateAvailable(date: String)
        case downloading
        case upToDate(date: String)
        case updated(date: String)
        case offlineError
        case verifyError
        case resetDone
    }

    private(set) var status: Status = .idle
    private(set) var activeManifest: DataPackManifest?
    private(set) var bundledManifest: DataPackManifest?
    private(set) var isUsingDownloadedOverlay = false
    private var pendingRemoteManifest: DataPackManifest?

    private let defaults: UserDefaults
    private let baseURL: URL
    private let features: FeatureFlags

    var autoCheckEnabled: Bool {
        didSet { defaults.set(autoCheckEnabled, forKey: Self.autoCheckKey) }
    }

    init(
        defaults: UserDefaults = .standard,
        baseURL: URL = DataPackUpdater.defaultBaseURL,
        features: FeatureFlags = .current
    ) {
        self.defaults = defaults
        self.baseURL = baseURL
        self.features = features
        if defaults.object(forKey: Self.autoCheckKey) != nil {
            self.autoCheckEnabled = defaults.bool(forKey: Self.autoCheckKey)
        } else {
            self.autoCheckEnabled = true
        }
    }

    var isBusy: Bool {
        status == .checking || status == .downloading
    }

    var hasPendingUpdate: Bool {
        if case .updateAvailable = status, pendingRemoteManifest != nil { return true }
        return false
    }

    func refreshLocalMetadata() async {
        let (bundled, overlay) = await Task.detached(priority: .utility) {
            let b = Self.readBundledManifest()
            let o = Self.activeOverlayDirectory(bundled: b).flatMap { dir in
                Self.readManifest(at: dir.appendingPathComponent("manifest.json"))
            }
            return (b, o)
        }.value
        bundledManifest = bundled
        if let overlay {
            activeManifest = overlay
            isUsingDownloadedOverlay = true
        } else {
            activeManifest = bundled
            isUsingDownloadedOverlay = false
        }
    }

    func maybeAutoCheckOnLaunch(locale: String) async {
        await refreshLocalMetadata()
        guard autoCheckEnabled else { return }
        guard ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] == nil else { return }
        let lastCheck = defaults.double(forKey: Self.lastAutoCheckKey)
        let now = Date().timeIntervalSince1970
        guard now - lastCheck >= Self.autoCheckInterval else { return }
        defaults.set(now, forKey: Self.lastAutoCheckKey)
        await checkForUpdates(locale: locale, silentOfflineFailure: true)
    }

    func checkForUpdates(locale: String, silentOfflineFailure: Bool = false) async {
        guard !isBusy else { return }
        if !silentOfflineFailure {
            status = .checking
        }
        await refreshLocalMetadata()

        let manifestURL = baseURL.appendingPathComponent(Self.manifestEndpoint)
        let currentHash = activeManifest?.contentHash
        let currentGeneratedAt = activeManifest?.generatedAt

        do {
            let remote = try await Self.fetchRemoteManifest(from: manifestURL)
            defaults.set(Date().timeIntervalSince1970, forKey: Self.lastAutoCheckKey)

            guard remote.version == Self.supportedSchemaVersion,
                  let remoteFiles = remote.files, !remoteFiles.isEmpty else {
                let dateStr = Self.formatDate(currentGeneratedAt, locale: locale)
                if !silentOfflineFailure { status = .upToDate(date: dateStr) }
                return
            }

            if Self.isNewer(remote: remote, thanHash: currentHash, thanDate: currentGeneratedAt) {
                pendingRemoteManifest = remote
                status = .updateAvailable(date: Self.formatDate(remote.generatedAt, locale: locale))
            } else {
                pendingRemoteManifest = nil
                if !silentOfflineFailure {
                    status = .upToDate(date: Self.formatDate(remote.generatedAt, locale: locale))
                }
            }
        } catch {
            if !silentOfflineFailure {
                status = .offlineError
            }
        }
    }

    func downloadAndInstallUpdate(
        locale: String,
        onReload: @escaping @MainActor () async -> Void
    ) async {
        guard !isBusy else { return }
        let targetManifest: DataPackManifest
        if let pending = pendingRemoteManifest {
            targetManifest = pending
        } else {
            await checkForUpdates(locale: locale, silentOfflineFailure: false)
            guard let fetched = pendingRemoteManifest else { return }
            targetManifest = fetched
        }

        guard let files = targetManifest.files, !files.isEmpty else {
            status = .verifyError
            return
        }

        status = .downloading
        let base = baseURL
        let features = features

        do {
            try await Task.detached(priority: .userInitiated) {
                try await Self.stageVerifyAndActivate(
                    manifest: targetManifest,
                    files: files,
                    baseURL: base,
                    features: features
                )
            }.value

            pendingRemoteManifest = nil
            await refreshLocalMetadata()
            await onReload()
            status = .updated(date: Self.formatDate(targetManifest.generatedAt, locale: locale))
        } catch let error as UpdateError {
            switch error {
            case .network:
                status = .offlineError
            case .verification:
                status = .verifyError
            }
        } catch {
            status = .offlineError
        }
    }

    func resetToBundled(onReload: @escaping @MainActor () async -> Void) async {
        guard !isBusy else { return }
        await Task.detached(priority: .userInitiated) {
            if let root = Self.overlayRootDirectory() {
                try? FileManager.default.removeItem(at: root)
            }
        }.value
        pendingRemoteManifest = nil
        await refreshLocalMetadata()
        await onReload()
        status = .resetDone
    }

    func formattedActiveDate(locale: String) -> String {
        Self.formatDate(activeManifest?.generatedAt, locale: locale)
    }

    // MARK: - Nonisolated Disk & Network Mechanics

    private enum UpdateError: Error {
        case network
        case verification
    }

    nonisolated static func formatDate(_ iso: String?, locale: String) -> String {
        guard let iso else { return "—" }
        let parser = ISO8601DateFormatter()
        parser.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let fallbackParser = ISO8601DateFormatter()
        guard let date = parser.date(from: iso) ?? fallbackParser.date(from: iso) else {
            return String(iso.prefix(10))
        }
        return date.formatted(
            .dateTime
                .year()
                .month(.abbreviated)
                .day()
                .locale(Locale(identifier: locale))
        )
    }

    nonisolated static func overlayRootDirectory() -> URL? {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)
            .first?
            .appendingPathComponent("PsyCards/DataPackOverlay", isDirectory: true)
    }

    /// Returns the verified `current/` overlay directory if it exists, matches
    /// schema v2, and is newer than the bundled `manifest.json`. Automatically
    /// purges stale overlays after an App Store binary update.
    nonisolated static func activeOverlayDirectory(bundled: DataPackManifest? = nil) -> URL? {
        guard let root = overlayRootDirectory() else { return nil }
        let currentDir = root.appendingPathComponent("current", isDirectory: true)
        let manifestURL = currentDir.appendingPathComponent("manifest.json")
        guard FileManager.default.fileExists(atPath: manifestURL.path),
              let overlay = readManifest(at: manifestURL) else {
            return nil
        }

        if overlay.version != supportedSchemaVersion {
            try? FileManager.default.removeItem(at: currentDir)
            return nil
        }

        let baseline = bundled ?? readBundledManifest()
        if let baseline {
            if let bHash = baseline.contentHash, let oHash = overlay.contentHash, bHash == oHash {
                try? FileManager.default.removeItem(at: currentDir)
                return nil
            }
            if let bDate = parseISODate(baseline.generatedAt),
               let oDate = parseISODate(overlay.generatedAt),
               bDate >= oDate {
                try? FileManager.default.removeItem(at: currentDir)
                return nil
            }
        }
        return currentDir
    }

    nonisolated static func readBundledManifest() -> DataPackManifest? {
        let candidates = [
            Bundle.main.bundleURL.appendingPathComponent("DataPack/manifest.json"),
            Bundle.main.url(forResource: "manifest", withExtension: "json", subdirectory: "DataPack"),
            Bundle.main.url(forResource: "manifest", withExtension: "json", subdirectory: "Resources/DataPack"),
        ]
        guard let url = candidates.compactMap({ $0 }).first(where: { FileManager.default.fileExists(atPath: $0.path) }) else {
            return nil
        }
        return readManifest(at: url)
    }

    nonisolated static func readManifest(at url: URL) -> DataPackManifest? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(DataPackManifest.self, from: data)
    }

    nonisolated static func bundledFileURL(logicalPath: String) -> URL? {
        let nsPath = logicalPath as NSString
        let ext = nsPath.pathExtension
        let baseName = (nsPath.lastPathComponent as NSString).deletingPathExtension
        let subdir = nsPath.deletingLastPathComponent
        let packSubdir = subdir.isEmpty ? "DataPack" : "DataPack/\(subdir)"
        let resSubdir = subdir.isEmpty ? "Resources/DataPack" : "Resources/DataPack/\(subdir)"
        let candidates = [
            Bundle.main.bundleURL.appendingPathComponent("DataPack/\(logicalPath)"),
            Bundle.main.url(forResource: baseName, withExtension: ext, subdirectory: packSubdir),
            Bundle.main.url(forResource: baseName, withExtension: ext, subdirectory: resSubdir),
        ]
        return candidates.compactMap { $0 }.first { FileManager.default.fileExists(atPath: $0.path) }
    }

    nonisolated static func sha256Hex(of data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    private nonisolated static func parseISODate(_ iso: String?) -> Date? {
        guard let iso else { return nil }
        let f1 = ISO8601DateFormatter()
        f1.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f1.date(from: iso) { return d }
        return ISO8601DateFormatter().date(from: iso)
    }

    private nonisolated static func isNewer(
        remote: DataPackManifest,
        thanHash currentHash: String?,
        thanDate currentDate: String?
    ) -> Bool {
        if let rHash = remote.contentHash, let cHash = currentHash, rHash == cHash {
            return false
        }
        if let rDate = parseISODate(remote.generatedAt),
           let cDate = parseISODate(currentDate) {
            return rDate > cDate
        }
        return remote.contentHash != nil && remote.contentHash != currentHash
    }

    private nonisolated static func makeEphemeralSession() -> URLSession {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieAcceptPolicy = .never
        config.urlCredentialStorage = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = 15
        config.timeoutIntervalForResource = 45
        return URLSession(configuration: config)
    }

    private nonisolated static func fetchRemoteManifest(from url: URL) async throws -> DataPackManifest {
        let session = makeEphemeralSession()
        defer { session.finishTasksAndInvalidate() }
        let (data, response) = try await session.data(from: url)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
            throw UpdateError.network
        }
        guard let decoded = try? JSONDecoder().decode(DataPackManifest.self, from: data) else {
            throw UpdateError.verification
        }
        return decoded
    }

    private nonisolated static func stageVerifyAndActivate(
        manifest: DataPackManifest,
        files: [String: DataPackFileEntry],
        baseURL: URL,
        features: FeatureFlags
    ) async throws {
        guard let root = overlayRootDirectory() else { throw UpdateError.verification }
        let fm = FileManager.default
        let stagingDir = root.appendingPathComponent("staging", isDirectory: true)
        let currentDir = root.appendingPathComponent("current", isDirectory: true)

        try? fm.removeItem(at: stagingDir)
        try fm.createDirectory(at: stagingDir, withIntermediateDirectories: true)

        let session = makeEphemeralSession()
        defer { session.finishTasksAndInvalidate() }

        for (logicalPath, meta) in files {
            // Prevent path traversal outside stagingDir
            guard !logicalPath.contains(".."), !logicalPath.hasPrefix("/") else {
                try? fm.removeItem(at: stagingDir)
                throw UpdateError.verification
            }

            let destination = stagingDir.appendingPathComponent(logicalPath)
            try fm.createDirectory(at: destination.deletingLastPathComponent(), withIntermediateDirectories: true)

            // Reuse existing verified bytes on device when SHA-256 already matches (delta update).
            if let reused = existingVerifiedBytes(logicalPath: logicalPath, expectedSha256: meta.sha256, currentOverlay: currentDir) {
                try reused.write(to: destination, options: .atomic)
                continue
            }

            guard let fileURL = URL(string: meta.url, relativeTo: baseURL)?.absoluteURL else {
                try? fm.removeItem(at: stagingDir)
                throw UpdateError.verification
            }

            let data: Data
            let response: URLResponse
            do {
                (data, response) = try await session.data(from: fileURL)
            } catch {
                try? fm.removeItem(at: stagingDir)
                throw UpdateError.network
            }
            guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
                try? fm.removeItem(at: stagingDir)
                throw UpdateError.network
            }
            let actualHash = sha256Hex(of: data)
            guard actualHash.lowercased() == meta.sha256.lowercased() else {
                try? fm.removeItem(at: stagingDir)
                throw UpdateError.verification
            }
            try data.write(to: destination, options: .atomic)
        }

        let manifestData = try JSONEncoder().encode(manifest)
        try manifestData.write(to: stagingDir.appendingPathComponent("manifest.json"), options: .atomic)

        // Validate full JSON schema decoding across all locales + local.json before activating.
        do {
            for loc in manifest.locales {
                _ = try DataPackStore.validateLocaleDirectory(stagingDir, locale: loc, features: features)
            }
            let localURL = stagingDir.appendingPathComponent("local.json")
            if fm.fileExists(atPath: localURL.path) {
                _ = try JSONDecoder().decode(LocalInfoPack.self, from: Data(contentsOf: localURL))
            }
        } catch {
            try? fm.removeItem(at: stagingDir)
            throw UpdateError.verification
        }

        // Atomic swap: staging -> current
        let backupDir = root.appendingPathComponent("previous", isDirectory: true)
        try? fm.removeItem(at: backupDir)
        if fm.fileExists(atPath: currentDir.path) {
            try fm.moveItem(at: currentDir, to: backupDir)
        }
        do {
            try fm.moveItem(at: stagingDir, to: currentDir)
            try? fm.removeItem(at: backupDir)
        } catch {
            if fm.fileExists(atPath: backupDir.path), !fm.fileExists(atPath: currentDir.path) {
                try? fm.moveItem(at: backupDir, to: currentDir)
            }
            throw UpdateError.verification
        }

        var rootURL = root
        var resourceValues = URLResourceValues()
        resourceValues.isExcludedFromBackup = true
        try? rootURL.setResourceValues(resourceValues)
    }

    private nonisolated static func existingVerifiedBytes(
        logicalPath: String,
        expectedSha256: String,
        currentOverlay: URL
    ) -> Data? {
        let expected = expectedSha256.lowercased()
        let overlayCandidate = currentOverlay.appendingPathComponent(logicalPath)
        if let data = try? Data(contentsOf: overlayCandidate), sha256Hex(of: data) == expected {
            return data
        }
        if let bundled = bundledFileURL(logicalPath: logicalPath),
           let data = try? Data(contentsOf: bundled),
           sha256Hex(of: data) == expected {
            return data
        }
        return nil
    }
}
