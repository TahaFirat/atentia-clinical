import Foundation
import CryptoKit
import FamilyControls
import ManagedSettings
import DeviceActivity

struct SelectedAppSummary: Codable, Equatable {
    let id: String
    let label: String
    let category: String
}

struct ActiveSessionState: Codable, Equatable {
    var sessionId: String
    var label: String?
    var startTimestampMs: Double
    var endTimestampMs: Double
    var strictMode: Bool
    var osEnforced: Bool
    var active: Bool
}

struct PersistedScheduleRecord: Codable, Equatable {
    var id: String
    var label: String
    var startHour: Int
    var startMinute: Int
    var endHour: Int
    var endMinute: Int
    var daysOfWeek: [Int]
    var enabled: Bool
    var strictMode: Bool
    var blockedAppIds: [String]
}

struct SharedShieldState: Codable, Equatable {
    var activeSession: ActiveSessionState?
    var schedules: [PersistedScheduleRecord] = []
    var activeScheduleIds: [String] = []
    var blockedAttemptCount: Int = 0
    var lastBlockedTimestampMs: Double?
    var entitlementPendingObserved: Bool = false
    var lastDiagnosticMessage: String?
    var lastObservedBuildVersion: String?
}

enum AtentiaSharedStore {
    static let appGroupIdentifier = "group.ch.atentia.clinical"
    static let sessionActivityName = DeviceActivityName("atentia.session.active")
    static let scheduleActivityPrefix = "atentia.schedule."
    private static let sessionStoreName = "ch.atentia.clinical.session"
    private static let scheduleStorePrefix = "ch.atentia.clinical.schedule."

    private static var storeDirectoryURL: URL? {
        if let groupURL = FileManager.default.containerURL(
            forSecurityApplicationGroupIdentifier: appGroupIdentifier
        ) {
            return groupURL.appendingPathComponent("AtentiaShieldStore", isDirectory: true)
        }
        return FileManager.default
            .urls(for: .applicationSupportDirectory, in: .userDomainMask)
            .first?
            .appendingPathComponent("AtentiaShieldStore", isDirectory: true)
    }

    private static var stateFileURL: URL? {
        storeDirectoryURL?.appendingPathComponent("shield_state.json", isDirectory: false)
    }

    private static var selectionFileURL: URL? {
        storeDirectoryURL?.appendingPathComponent("family_activity_selection.plist", isDirectory: false)
    }

    private static func ensureDirectoryExists() {
        guard let dirURL = storeDirectoryURL else { return }
        if !FileManager.default.fileExists(atPath: dirURL.path) {
            try? FileManager.default.createDirectory(at: dirURL, withIntermediateDirectories: true)
        }
    }

    private static func readDataCoordinated(from url: URL) -> Data? {
        let coordinator = NSFileCoordinator(filePresenter: nil)
        var coordError: NSError?
        var loadedData: Data?
        coordinator.coordinate(readingItemAt: url, options: [], error: &coordError) { readURL in
            loadedData = try? Data(contentsOf: readURL)
        }
        if loadedData == nil {
            loadedData = try? Data(contentsOf: url)
        }
        return loadedData
    }

    private static func decodeState(from url: URL) -> SharedShieldState? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(SharedShieldState.self, from: data)
    }

    static func readState() -> SharedShieldState {
        guard let url = stateFileURL,
              let data = readDataCoordinated(from: url),
              let state = try? JSONDecoder().decode(SharedShieldState.self, from: data) else {
            return SharedShieldState()
        }
        return state
    }

    @discardableResult
    static func mutateState<T>(_ transform: (inout SharedShieldState) -> T) -> T {
        ensureDirectoryExists()
        guard let url = stateFileURL else {
            var fallback = SharedShieldState()
            return transform(&fallback)
        }

        let coordinator = NSFileCoordinator(filePresenter: nil)
        var coordError: NSError?
        var result: T!

        coordinator.coordinate(writingItemAt: url, options: .forReplacing, error: &coordError) { writeURL in
            var state = decodeState(from: writeURL) ?? SharedShieldState()
            result = transform(&state)
            if let encoded = try? JSONEncoder().encode(state) {
                try? encoded.write(to: writeURL, options: .atomic)
            }
        }

        if coordError != nil {
            var state = decodeState(from: url) ?? SharedShieldState()
            result = transform(&state)
            if let encoded = try? JSONEncoder().encode(state) {
                try? encoded.write(to: url, options: .atomic)
            }
        }

        return result
    }

    static func saveSelection(_ selection: FamilyActivitySelection) {
        ensureDirectoryExists()
        guard let url = selectionFileURL else { return }

        let encoder = PropertyListEncoder()
        encoder.outputFormat = .binary
        guard let data = try? encoder.encode(selection) else { return }

        let coordinator = NSFileCoordinator(filePresenter: nil)
        var coordError: NSError?
        coordinator.coordinate(writingItemAt: url, options: .forReplacing, error: &coordError) { writeURL in
            try? data.write(to: writeURL, options: .atomic)
        }
        if coordError != nil {
            try? data.write(to: url, options: .atomic)
        }
    }

    static func loadSelection() -> FamilyActivitySelection {
        guard let url = selectionFileURL,
              let data = readDataCoordinated(from: url) else {
            return FamilyActivitySelection()
        }
        let decoder = PropertyListDecoder()
        return (try? decoder.decode(FamilyActivitySelection.self, from: data)) ?? FamilyActivitySelection()
    }

    static func summarizeSelection(_ selection: FamilyActivitySelection) -> (count: Int, apps: [SelectedAppSummary], token: String?) {
        let encoder = PropertyListEncoder()
        encoder.outputFormat = .binary

        var apps: [SelectedAppSummary] = []

        let appHashes = selection.applicationTokens.map { token -> String in
            let data = (try? encoder.encode(token)) ?? Data()
            return sha256Prefix(data, length: 12)
        }.sorted()
        for (index, hash) in appHashes.enumerated() {
            apps.append(SelectedAppSummary(
                id: "ios-app-\(hash)",
                label: "Protected App \(index + 1)",
                category: "app"
            ))
        }

        let categoryHashes = selection.categoryTokens.map { token -> String in
            let data = (try? encoder.encode(token)) ?? Data()
            return sha256Prefix(data, length: 12)
        }.sorted()
        for (index, hash) in categoryHashes.enumerated() {
            apps.append(SelectedAppSummary(
                id: "ios-cat-\(hash)",
                label: "App Category \(index + 1)",
                category: "category"
            ))
        }

        let webHashes = selection.webDomainTokens.map { token -> String in
            let data = (try? encoder.encode(token)) ?? Data()
            return sha256Prefix(data, length: 12)
        }.sorted()
        for (index, hash) in webHashes.enumerated() {
            apps.append(SelectedAppSummary(
                id: "ios-web-\(hash)",
                label: "Protected Website \(index + 1)",
                category: "web_domain"
            ))
        }

        let totalCount = selection.applicationTokens.count
            + selection.categoryTokens.count
            + selection.webDomainTokens.count

        let tokenDigest: String?
        if totalCount > 0, let encodedSelection = try? encoder.encode(selection) {
            tokenDigest = sha256Prefix(encodedSelection, length: 24)
        } else {
            tokenDigest = nil
        }

        return (totalCount, apps, tokenDigest)
    }

    static func selectionHasTokens(_ selection: FamilyActivitySelection) -> Bool {
        return !selection.applicationTokens.isEmpty
            || !selection.categoryTokens.isEmpty
            || !selection.webDomainTokens.isEmpty
    }

    static func sessionStore() -> ManagedSettingsStore {
        if #available(iOS 16.0, *) {
            return ManagedSettingsStore(named: ManagedSettingsStore.Name(sessionStoreName))
        } else {
            return ManagedSettingsStore()
        }
    }

    static func scheduleStore(for scheduleId: String) -> ManagedSettingsStore {
        if #available(iOS 16.0, *) {
            return ManagedSettingsStore(named: ManagedSettingsStore.Name("\(scheduleStorePrefix)\(scheduleId)"))
        } else {
            return ManagedSettingsStore()
        }
    }

    static func applySelection(_ selection: FamilyActivitySelection, to store: ManagedSettingsStore) {
        store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
        store.shield.applicationCategories = selection.categoryTokens.isEmpty
            ? nil
            : ShieldSettings.ActivityCategoryPolicy.specific(selection.categoryTokens)
        store.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
        store.shield.webDomainCategories = selection.categoryTokens.isEmpty
            ? nil
            : ShieldSettings.ActivityCategoryPolicy.specific(selection.categoryTokens)
    }

    private static func clearShieldSettings(on store: ManagedSettingsStore) {
        store.shield.applications = nil
        store.shield.applicationCategories = nil
        store.shield.webDomains = nil
        store.shield.webDomainCategories = nil
    }

    static func clearSessionShield() {
        if #available(iOS 16.0, *) {
            sessionStore().clearAllSettings()
        } else {
            let state = readState()
            if state.activeScheduleIds.isEmpty {
                clearShieldSettings(on: ManagedSettingsStore())
            }
        }
    }

    static func clearScheduleShield(scheduleId: String) {
        if #available(iOS 16.0, *) {
            scheduleStore(for: scheduleId).clearAllSettings()
        } else {
            let state = readState()
            let hasOtherSchedules = state.activeScheduleIds.contains { $0 != scheduleId }
            let hasActiveSession = state.activeSession?.active == true
            if !hasOtherSchedules && !hasActiveSession {
                clearShieldSettings(on: ManagedSettingsStore())
            }
        }
    }

    static func scheduleActivityName(for scheduleId: String) -> DeviceActivityName {
        DeviceActivityName("\(scheduleActivityPrefix)\(scheduleId)")
    }

    static func scheduleId(from activityName: DeviceActivityName) -> String? {
        let raw = activityName.rawValue
        guard raw.hasPrefix(scheduleActivityPrefix) else { return nil }
        return String(raw.dropFirst(scheduleActivityPrefix.count))
    }

    @discardableResult
    static func reconcileExpiredSession(nowMs: Double = Date().timeIntervalSince1970 * 1000.0) -> SharedShieldState {
        var expiredDetected = false
        let updated = mutateState { state in
            if var session = state.activeSession, session.active, nowMs >= session.endTimestampMs {
                session.active = false
                state.activeSession = session
                expiredDetected = true
            }
            return state
        }
        if expiredDetected {
            clearSessionShield()
        }
        return updated
    }

    static func incrementBlockedAttempt(timestampMs: Double = Date().timeIntervalSince1970 * 1000.0) {
        mutateState { state in
            state.blockedAttemptCount += 1
            state.lastBlockedTimestampMs = timestampMs
        }
    }

    static func currentActiveLabel() -> String? {
        let state = reconcileExpiredSession()
        if let session = state.activeSession, session.active,
           let label = session.label?.trimmingCharacters(in: .whitespacesAndNewlines),
           !label.isEmpty {
            return label
        }
        if let activeScheduleId = state.activeScheduleIds.first,
           let schedule = state.schedules.first(where: { $0.id == activeScheduleId }) {
            let trimmed = schedule.label.trimmingCharacters(in: .whitespacesAndNewlines)
            return trimmed.isEmpty ? nil : trimmed
        }
        return nil
    }

    private static func sha256Prefix(_ data: Data, length: Int) -> String {
        let digest = SHA256.hash(data: data)
        let hex = digest.map { String(format: "%02x", $0) }.joined()
        return String(hex.prefix(length))
    }
}
