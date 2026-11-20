import Foundation
import UIKit
import SwiftUI
import UserNotifications
import Capacitor
import FamilyControls
import ManagedSettings
import DeviceActivity

private enum ProvisioningInspectionResult {
    case presentApproved
    case presentPending
    case notFound
}

@available(iOS 15.0, *)
private struct AtentiaAppPickerSheet: View {
    @State var selection: FamilyActivitySelection
    let onCancel: () -> Void
    let onDone: (FamilyActivitySelection) -> Void

    var body: some View {
        if #available(iOS 16.0, *) {
            NavigationStack {
                pickerContent
            }
        } else {
            NavigationView {
                pickerContent
            }
            .navigationViewStyle(.stack)
        }
    }

    private var pickerContent: some View {
        FamilyActivityPicker(selection: $selection)
            .navigationTitle("Select Distracting Apps")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") {
                        onCancel()
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button {
                        onDone(selection)
                    } label: {
                        Text("Done").fontWeight(.semibold)
                    }
                }
            }
    }
}

@available(iOS 15.0, *)
private final class AtentiaAppPickerHostingController: UIHostingController<AtentiaAppPickerSheet>, UIAdaptivePresentationControllerDelegate {
    private var onAdaptiveDismiss: (() -> Void)?

    init(
        initialSelection: FamilyActivitySelection,
        onCancel: @escaping () -> Void,
        onDone: @escaping (FamilyActivitySelection) -> Void,
        onAdaptiveDismiss: @escaping () -> Void
    ) {
        self.onAdaptiveDismiss = onAdaptiveDismiss
        let sheet = AtentiaAppPickerSheet(
            selection: initialSelection,
            onCancel: onCancel,
            onDone: onDone
        )
        super.init(rootView: sheet)
    }

    @available(*, unavailable)
    @MainActor required dynamic init?(coder aDecoder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        onAdaptiveDismiss?()
        onAdaptiveDismiss = nil
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        if isBeingDismissed || navigationController?.isBeingDismissed == true {
            onAdaptiveDismiss?()
            onAdaptiveDismiss = nil
        }
    }
}

@objc(AtentiaShieldPlugin)
public final class AtentiaShieldPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AtentiaShieldPlugin"
    public let jsName = "AtentiaShield"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getCapabilities", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openPermissionSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "presentAppPicker", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getInstalledApps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startBlockingSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopBlockingSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "syncSchedules", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getBlockingStatus", returnType: CAPPluginReturnPromise)
    ]

    @objc func getCapabilities(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let notificationsGranted = settings.authorizationStatus == .authorized
                || settings.authorizationStatus == .provisional
                || settings.authorizationStatus == .ephemeral

            #if targetEnvironment(simulator)
            call.resolve([
                "platform": "ios",
                "familyControlsSupported": false,
                "familyControlsEntitlementStatus": "unsupported",
                "authorizationStatus": "unsupported",
                "notificationsGranted": notificationsGranted,
                "detailMessage": "Apple Screen Time Family Controls require a physical iOS device and are unavailable in the iOS Simulator."
            ])
            #else
            if #available(iOS 16.0, *) {
                let provision = self.inspectEmbeddedMobileProvision()
                let isEntitlementPending = self.resolveEffectiveEntitlementPending(provision: provision)
                let authStatus = AuthorizationCenter.shared.authorizationStatus

                let entitlementStatus: String
                let normalizedAuthStatus: String
                let detailMessage: String

                switch authStatus {
                case .approved:
                    entitlementStatus = "approved"
                    normalizedAuthStatus = "approved"
                    detailMessage = "Screen Time Family Controls authorization is active."
                case .denied:
                    if isEntitlementPending {
                        entitlementStatus = "entitlement_pending"
                        normalizedAuthStatus = "entitlement_pending"
                        detailMessage = "com.apple.developer.family-controls entitlement is pending distribution approval for Team U3YT2CXH58."
                    } else {
                        entitlementStatus = "approved"
                        normalizedAuthStatus = "denied"
                        detailMessage = "Screen Time access was denied. Enable Screen Time access in iOS Settings."
                    }
                case .notDetermined:
                    if isEntitlementPending {
                        entitlementStatus = "entitlement_pending"
                        normalizedAuthStatus = "entitlement_pending"
                        detailMessage = "com.apple.developer.family-controls entitlement is not yet enabled on the active provisioning profile for Team U3YT2CXH58."
                    } else {
                        entitlementStatus = (provision == .presentApproved) ? "approved" : "not_determined"
                        normalizedAuthStatus = "not_determined"
                        detailMessage = "Screen Time authorization has not been requested yet."
                    }
                @unknown default:
                    entitlementStatus = isEntitlementPending ? "entitlement_pending" : "not_determined"
                    normalizedAuthStatus = isEntitlementPending ? "entitlement_pending" : "not_determined"
                    detailMessage = "Screen Time authorization status could not be determined."
                }

                call.resolve([
                    "platform": "ios",
                    "familyControlsSupported": true,
                    "familyControlsEntitlementStatus": entitlementStatus,
                    "authorizationStatus": normalizedAuthStatus,
                    "notificationsGranted": notificationsGranted,
                    "detailMessage": detailMessage
                ])
            } else {
                call.resolve([
                    "platform": "ios",
                    "familyControlsSupported": false,
                    "familyControlsEntitlementStatus": "unsupported",
                    "authorizationStatus": "unsupported",
                    "notificationsGranted": notificationsGranted,
                    "detailMessage": "Individual Screen Time blocking requires iOS 16.0 or later."
                ])
            }
            #endif
        }
    }

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        #if targetEnvironment(simulator)
        call.resolve([
            "granted": false,
            "status": "unsupported",
            "detailMessage": "Screen Time Family Controls authorization requires a physical iOS device."
        ])
        return
        #else
        guard #available(iOS 16.0, *) else {
            call.resolve([
                "granted": false,
                "status": "unsupported",
                "detailMessage": "Individual Screen Time authorization requires iOS 16.0 or later."
            ])
            return
        }

        let provision = inspectEmbeddedMobileProvision()
        let currentVersion = currentAppBuildVersion()
        _ = resolveEffectiveEntitlementPending(provision: provision)

        if provision == .presentPending && AuthorizationCenter.shared.authorizationStatus != .approved {
            let message = "com.apple.developer.family-controls entitlement is pending Apple Developer approval on Team U3YT2CXH58."
            AtentiaSharedStore.mutateState { state in
                state.entitlementPendingObserved = true
                state.lastDiagnosticMessage = message
                state.lastObservedBuildVersion = currentVersion
            }
            call.resolve([
                "granted": false,
                "status": "entitlement_pending",
                "detailMessage": message
            ])
            return
        }

        Task { @MainActor in
            do {
                try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
                AtentiaSharedStore.mutateState { state in
                    state.entitlementPendingObserved = false
                    state.lastDiagnosticMessage = nil
                    state.lastObservedBuildVersion = currentVersion
                }
                let updated = AuthorizationCenter.shared.authorizationStatus
                let granted = updated == .approved
                let status: String
                let detail: String
                switch updated {
                case .approved:
                    status = "approved"
                    detail = "Screen Time Family Controls authorization granted."
                case .denied:
                    status = "denied"
                    detail = "Screen Time access was denied."
                case .notDetermined:
                    status = "not_determined"
                    detail = "Screen Time authorization was not completed."
                @unknown default:
                    status = "not_determined"
                    detail = "Screen Time authorization status is undetermined."
                }
                call.resolve([
                    "granted": granted,
                    "status": status,
                    "detailMessage": detail
                ])
            } catch let fcError as FamilyControlsError {
                let mapped = self.mapFamilyControlsError(fcError, provision: provision)
                if provision != .presentApproved && mapped.status == "entitlement_pending" {
                    AtentiaSharedStore.mutateState { state in
                        state.entitlementPendingObserved = true
                        state.lastDiagnosticMessage = mapped.detailMessage
                        state.lastObservedBuildVersion = currentVersion
                    }
                }
                call.resolve([
                    "granted": false,
                    "status": mapped.status,
                    "detailMessage": mapped.detailMessage
                ])
            } catch {
                let mapped = self.mapGenericAuthorizationError(error, provision: provision)
                if provision != .presentApproved && mapped.status == "entitlement_pending" {
                    AtentiaSharedStore.mutateState { state in
                        state.entitlementPendingObserved = true
                        state.lastDiagnosticMessage = mapped.detailMessage
                        state.lastObservedBuildVersion = currentVersion
                    }
                }
                call.resolve([
                    "granted": false,
                    "status": mapped.status,
                    "detailMessage": mapped.detailMessage
                ])
            }
        }
        #endif
    }

    @objc func openPermissionSettings(_ call: CAPPluginCall) {
        let permission = call.getString("permission") ?? "app_settings"
        Task { @MainActor in
            let targetURLString: String
            if permission == "notifications" {
                if #available(iOS 16.0, *) {
                    targetURLString = UIApplication.openNotificationSettingsURLString
                } else {
                    targetURLString = UIApplication.openSettingsURLString
                }
            } else {
                targetURLString = UIApplication.openSettingsURLString
            }

            guard let url = URL(string: targetURLString), UIApplication.shared.canOpenURL(url) else {
                call.resolve(["opened": false])
                return
            }

            let opened = await UIApplication.shared.open(url, options: [:])
            call.resolve(["opened": opened])
        }
    }

    @objc func presentAppPicker(_ call: CAPPluginCall) {
        let existingSelection = AtentiaSharedStore.loadSelection()
        let existingSummary = AtentiaSharedStore.summarizeSelection(existingSelection)

        #if targetEnvironment(simulator)
        call.resolve(buildPickerResponse(cancelled: true, summary: existingSummary))
        return
        #else
        guard #available(iOS 16.0, *) else {
            call.resolve(buildPickerResponse(cancelled: true, summary: existingSummary))
            return
        }

        let provision = inspectEmbeddedMobileProvision()
        guard !resolveEffectiveEntitlementPending(provision: provision),
              AuthorizationCenter.shared.authorizationStatus == .approved else {
            call.resolve(buildPickerResponse(cancelled: true, summary: existingSummary))
            return
        }

        Task { @MainActor [weak self] in
            guard let self = self,
                  let rootPresenter = self.bridge?.viewController else {
                call.resolve(self?.buildPickerResponse(cancelled: true, summary: existingSummary) ?? [
                    "cancelled": true,
                    "selectionCount": existingSummary.count,
                    "selectedApps": []
                ])
                return
            }

            var presenter = rootPresenter
            while let presented = presenter.presentedViewController, !presented.isBeingDismissed {
                presenter = presented
            }
            guard presenter.presentedViewController == nil,
                  !presenter.isBeingDismissed,
                  !(presenter is UIAlertController),
                  presenter.viewIfLoaded?.window != nil else {
                call.resolve(self.buildPickerResponse(cancelled: true, summary: existingSummary))
                return
            }

            var didComplete = false
            weak var presentedVC: AtentiaAppPickerHostingController?

            let completeOnce: @MainActor (Bool, FamilyActivitySelection) -> Void = { cancelled, finalSelection in
                guard !didComplete else { return }
                didComplete = true

                let resolvedSummary: (count: Int, apps: [SelectedAppSummary], token: String?)
                if cancelled {
                    resolvedSummary = AtentiaSharedStore.summarizeSelection(AtentiaSharedStore.loadSelection())
                } else {
                    AtentiaSharedStore.saveSelection(finalSelection)
                    resolvedSummary = AtentiaSharedStore.summarizeSelection(finalSelection)
                }

                let response = self.buildPickerResponse(cancelled: cancelled, summary: resolvedSummary)
                if let vc = presentedVC, vc.presentingViewController != nil, !vc.isBeingDismissed {
                    vc.dismiss(animated: true) {
                        call.resolve(response)
                    }
                } else {
                    call.resolve(response)
                }
            }

            let hosting = AtentiaAppPickerHostingController(
                initialSelection: existingSelection,
                onCancel: {
                    Task { @MainActor in completeOnce(true, existingSelection) }
                },
                onDone: { updatedSelection in
                    Task { @MainActor in completeOnce(false, updatedSelection) }
                },
                onAdaptiveDismiss: {
                    Task { @MainActor in completeOnce(true, existingSelection) }
                }
            )
            presentedVC = hosting
            hosting.modalPresentationStyle = .formSheet
            hosting.presentationController?.delegate = hosting
            presenter.present(hosting, animated: true)
        }
        #endif
    }

    @objc func getInstalledApps(_ call: CAPPluginCall) {
        let selection = AtentiaSharedStore.loadSelection()
        let summary = AtentiaSharedStore.summarizeSelection(selection)
        let appsPayload: [[String: Any]] = summary.apps.map { item in
            [
                "id": item.id,
                "label": item.label,
                "isRecommendedDistractor": true
            ]
        }
        call.resolve(["apps": appsPayload])
    }

    @objc func startBlockingSession(_ call: CAPPluginCall) {
        guard let sessionId = call.getString("sessionId")?.trimmingCharacters(in: .whitespacesAndNewlines),
              !sessionId.isEmpty else {
            call.resolve([
                "active": false,
                "osEnforced": false,
                "reason": "INVALID_SESSION_ID"
            ])
            return
        }

        let durationMinutes = call.getInt("durationMinutes") ?? 0
        let endTimestampMs = call.getDouble("endTimestampMs") ?? 0
        let strictMode = call.getBool("strictMode") ?? false
        let label = call.getString("label")
        let nowMs = Date().timeIntervalSince1970 * 1000.0

        if durationMinutes <= 0 || endTimestampMs <= nowMs {
            call.resolve([
                "active": false,
                "osEnforced": false,
                "reason": "INVALID_SESSION_WINDOW"
            ])
            return
        }

        #if targetEnvironment(simulator)
        call.resolve([
            "active": false,
            "osEnforced": false,
            "reason": "SIMULATOR_UNSUPPORTED"
        ])
        return
        #else
        guard #available(iOS 16.0, *) else {
            call.resolve([
                "active": false,
                "osEnforced": false,
                "reason": "IOS_VERSION_UNSUPPORTED"
            ])
            return
        }

        let provision = inspectEmbeddedMobileProvision()
        if resolveEffectiveEntitlementPending(provision: provision) {
            call.resolve([
                "active": false,
                "osEnforced": false,
                "reason": "entitlement_pending"
            ])
            return
        }

        guard AuthorizationCenter.shared.authorizationStatus == .approved else {
            call.resolve([
                "active": false,
                "osEnforced": false,
                "reason": "AUTHORIZATION_REQUIRED"
            ])
            return
        }

        let selection = AtentiaSharedStore.loadSelection()
        guard AtentiaSharedStore.selectionHasTokens(selection) else {
            call.resolve([
                "active": false,
                "osEnforced": false,
                "reason": "NO_APPS_SELECTED"
            ])
            return
        }

        AtentiaSharedStore.applySelection(selection, to: AtentiaSharedStore.sessionStore())

        let sessionState = ActiveSessionState(
            sessionId: sessionId,
            label: label,
            startTimestampMs: nowMs,
            endTimestampMs: endTimestampMs,
            strictMode: strictMode,
            osEnforced: true,
            active: true
        )

        AtentiaSharedStore.mutateState { state in
            state.activeSession = sessionState
            state.blockedAttemptCount = 0
            state.lastBlockedTimestampMs = nil
        }

        let center = DeviceActivityCenter()
        center.stopMonitoring([AtentiaSharedStore.sessionActivityName])

        // Apple DeviceActivitySchedule requires a minimum 15-minute interval.
        // Shorter sessions remain immediately enforced via ManagedSettingsStore
        // and expire via reconcileExpiredSession() / stopBlockingSession().
        if durationMinutes >= 15 && durationMinutes < 1440 {
            let startDate = Date(timeIntervalSince1970: nowMs / 1000.0)
            let endDate = Date(timeIntervalSince1970: endTimestampMs / 1000.0)
            let calendar = Calendar.current
            let startComponents = calendar.dateComponents([.hour, .minute, .second], from: startDate)
            let endComponents = calendar.dateComponents([.hour, .minute, .second], from: endDate)
            let schedule = DeviceActivitySchedule(
                intervalStart: startComponents,
                intervalEnd: endComponents,
                repeats: false
            )
            try? center.startMonitoring(AtentiaSharedStore.sessionActivityName, during: schedule)
        }

        call.resolve([
            "active": true,
            "osEnforced": true
        ])
        #endif
    }

    @objc func stopBlockingSession(_ call: CAPPluginCall) {
        let requestedSessionId = call.getString("sessionId")
        let reconciled = AtentiaSharedStore.reconcileExpiredSession()

        let shouldStop: Bool
        if let requested = requestedSessionId, !requested.isEmpty {
            shouldStop = reconciled.activeSession?.sessionId == requested
        } else {
            shouldStop = true
        }

        if shouldStop {
            DeviceActivityCenter().stopMonitoring([AtentiaSharedStore.sessionActivityName])
            AtentiaSharedStore.clearSessionShield()
            AtentiaSharedStore.mutateState { state in
                if var session = state.activeSession {
                    session.active = false
                    state.activeSession = session
                }
            }
        }

        let latest = AtentiaSharedStore.readState()
        let isRemainingActive = (latest.activeSession?.active == true) || !latest.activeScheduleIds.isEmpty
        call.resolve([
            "active": isRemainingActive,
            "blockedAttemptCount": latest.blockedAttemptCount
        ])
    }

    @objc func syncSchedules(_ call: CAPPluginCall) {
        let rawSchedules = call.getArray("schedules") ?? []
        var parsedSchedules: [PersistedScheduleRecord] = []

        for item in rawSchedules {
            guard let dict = item as? [String: Any],
                  let id = dict["id"] as? String,
                  !id.isEmpty else {
                continue
            }

            let label = (dict["label"] as? String) ?? "Focus Protocol"
            let startHour = (dict["startHour"] as? NSNumber)?.intValue ?? 0
            let startMinute = (dict["startMinute"] as? NSNumber)?.intValue ?? 0
            let endHour = (dict["endHour"] as? NSNumber)?.intValue ?? 0
            let endMinute = (dict["endMinute"] as? NSNumber)?.intValue ?? 0
            let enabled = (dict["enabled"] as? Bool) ?? false
            let strictMode = (dict["strictMode"] as? Bool) ?? false
            let daysOfWeek = (dict["daysOfWeek"] as? [NSNumber])?.map { $0.intValue } ?? []
            let blockedAppIds = (dict["blockedAppIds"] as? [String]) ?? []

            parsedSchedules.append(PersistedScheduleRecord(
                id: id,
                label: label,
                startHour: startHour,
                startMinute: startMinute,
                endHour: endHour,
                endMinute: endMinute,
                daysOfWeek: daysOfWeek,
                enabled: enabled,
                strictMode: strictMode,
                blockedAppIds: blockedAppIds
            ))
        }

        let previousState = AtentiaSharedStore.readState()
        let previousActivityNames = previousState.schedules.map {
            AtentiaSharedStore.scheduleActivityName(for: $0.id)
        }

        let center = DeviceActivityCenter()
        if !previousActivityNames.isEmpty {
            center.stopMonitoring(previousActivityNames)
        }

        let newEnabledIds = Set(parsedSchedules.filter { $0.enabled }.map { $0.id })
        for oldId in previousState.activeScheduleIds where !newEnabledIds.contains(oldId) {
            AtentiaSharedStore.clearScheduleShield(scheduleId: oldId)
        }

        AtentiaSharedStore.mutateState { state in
            state.schedules = parsedSchedules
            state.activeScheduleIds.removeAll { !newEnabledIds.contains($0) }
        }

        #if targetEnvironment(simulator)
        call.resolve([
            "synced": true,
            "osScheduledCount": 0
        ])
        return
        #else
        guard #available(iOS 16.0, *) else {
            call.resolve([
                "synced": true,
                "osScheduledCount": 0
            ])
            return
        }

        let provision = inspectEmbeddedMobileProvision()
        guard !resolveEffectiveEntitlementPending(provision: provision),
              AuthorizationCenter.shared.authorizationStatus == .approved else {
            call.resolve([
                "synced": true,
                "osScheduledCount": 0
            ])
            return
        }

        let selection = AtentiaSharedStore.loadSelection()
        let hasTokens = AtentiaSharedStore.selectionHasTokens(selection)
        var osScheduledCount = 0
        var activeNowIds: [String] = []

        for schedule in parsedSchedules where schedule.enabled {
            let durationMinutes = scheduleDurationMinutes(schedule)
            guard durationMinutes >= 15 else { continue }

            let startComponents = DateComponents(hour: schedule.startHour, minute: schedule.startMinute)
            let endComponents = DateComponents(hour: schedule.endHour, minute: schedule.endMinute)
            let activitySchedule = DeviceActivitySchedule(
                intervalStart: startComponents,
                intervalEnd: endComponents,
                repeats: true
            )
            let activityName = AtentiaSharedStore.scheduleActivityName(for: schedule.id)

            do {
                try center.startMonitoring(activityName, during: activitySchedule)
                osScheduledCount += 1

                if hasTokens && isScheduleCurrentlyActive(schedule) {
                    AtentiaSharedStore.applySelection(
                        selection,
                        to: AtentiaSharedStore.scheduleStore(for: schedule.id)
                    )
                    activeNowIds.append(schedule.id)
                } else if !isScheduleCurrentlyActive(schedule) {
                    AtentiaSharedStore.clearScheduleShield(scheduleId: schedule.id)
                }
            } catch {
                // Skip schedules rejected by DeviceActivityCenter while preserving remaining schedules
                continue
            }
        }

        AtentiaSharedStore.mutateState { state in
            for id in activeNowIds where !state.activeScheduleIds.contains(id) {
                state.activeScheduleIds.append(id)
            }
        }

        call.resolve([
            "synced": true,
            "osScheduledCount": osScheduledCount
        ])
        #endif
    }

    @objc func getBlockingStatus(_ call: CAPPluginCall) {
        let state = AtentiaSharedStore.reconcileExpiredSession()
        let nowMs = Date().timeIntervalSince1970 * 1000.0

        let sessionActive = state.activeSession?.active == true
            && (state.activeSession?.endTimestampMs ?? 0) > nowMs
        let scheduleActive = !state.activeScheduleIds.isEmpty
        let isActive = sessionActive || scheduleActive

        var osEnforced = false
        if sessionActive, let session = state.activeSession {
            osEnforced = session.osEnforced
        } else if scheduleActive {
            osEnforced = true
        }

        var response: [String: Any] = [
            "active": isActive,
            "osEnforced": osEnforced,
            "blockedAttemptCount": state.blockedAttemptCount
        ]

        if sessionActive, let session = state.activeSession {
            response["activeSessionId"] = session.sessionId
            let remaining = max(0, Int(ceil((session.endTimestampMs - nowMs) / 1000.0)))
            response["remainingSeconds"] = remaining
        } else if scheduleActive, let firstScheduleId = state.activeScheduleIds.first {
            response["activeSessionId"] = "schedule:\(firstScheduleId)"
        }

        if let lastBlocked = state.lastBlockedTimestampMs {
            response["lastBlockedTimestampMs"] = lastBlocked
        }

        call.resolve(response)
    }

    // MARK: - Helpers

    private func buildPickerResponse(
        cancelled: Bool,
        summary: (count: Int, apps: [SelectedAppSummary], token: String?)
    ) -> [String: Any] {
        var payload: [String: Any] = [
            "cancelled": cancelled,
            "selectionCount": summary.count,
            "selectedApps": summary.apps.map { item in
                [
                    "id": item.id,
                    "label": item.label,
                    "category": item.category
                ]
            }
        ]
        if let token = summary.token {
            payload["selectionToken"] = token
        }
        return payload
    }

    private func inspectEmbeddedMobileProvision() -> ProvisioningInspectionResult {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let rawData = try? Data(contentsOf: url) else {
            return .notFound
        }

        let startMarker = Data("<?xml".utf8)
        let endMarker = Data("</plist>".utf8)
        guard let startRange = rawData.range(of: startMarker),
              let endRange = rawData.range(of: endMarker, options: .backwards),
              startRange.lowerBound < endRange.upperBound else {
            return .notFound
        }

        let plistData = rawData.subdata(in: startRange.lowerBound..<endRange.upperBound)
        guard let plist = try? PropertyListSerialization.propertyList(
            from: plistData,
            options: [],
            format: nil
        ) as? [String: Any],
              let entitlements = plist["Entitlements"] as? [String: Any] else {
            return .notFound
        }

        if let approved = entitlements["com.apple.developer.family-controls"] as? Bool, approved {
            return .presentApproved
        }
        return .presentPending
    }

    private func currentAppBuildVersion() -> String {
        let info = Bundle.main.infoDictionary
        let shortVersion = (info?["CFBundleShortVersionString"] as? String) ?? "0"
        let buildNumber = (info?["CFBundleVersion"] as? String) ?? "0"
        return "\(shortVersion)-\(buildNumber)"
    }

    @available(iOS 16.0, *)
    private func resolveEffectiveEntitlementPending(provision: ProvisioningInspectionResult) -> Bool {
        let currentVersion = currentAppBuildVersion()
        var state = AtentiaSharedStore.readState()

        if state.lastObservedBuildVersion != currentVersion {
            state = AtentiaSharedStore.mutateState { mutableState in
                mutableState.lastObservedBuildVersion = currentVersion
                mutableState.entitlementPendingObserved = false
                mutableState.lastDiagnosticMessage = nil
                return mutableState
            }
        }

        if AuthorizationCenter.shared.authorizationStatus == .approved || provision == .presentApproved {
            if state.entitlementPendingObserved || state.lastDiagnosticMessage != nil {
                AtentiaSharedStore.mutateState { mutableState in
                    mutableState.entitlementPendingObserved = false
                    mutableState.lastDiagnosticMessage = nil
                    mutableState.lastObservedBuildVersion = currentVersion
                }
            }
            return false
        }

        if provision == .presentPending {
            return true
        }

        return state.entitlementPendingObserved
    }

    @available(iOS 16.0, *)
    private func mapFamilyControlsError(
        _ error: FamilyControlsError,
        provision: ProvisioningInspectionResult
    ) -> (status: String, detailMessage: String) {
        if provision == .presentPending || isEntitlementRelatedError(error) {
            return (
                "entitlement_pending",
                "com.apple.developer.family-controls entitlement is not approved or provisioned on Team U3YT2CXH58 (\(error.localizedDescription))."
            )
        }

        switch error {
        case .restricted:
            return ("denied", "Screen Time access is restricted by device policy or Screen Time settings.")
        case .unavailable:
            return ("unsupported", "Family Controls authorization is currently unavailable on this device.")
        case .authorizationConflict:
            return ("denied", "Another app already holds Family Controls authorization on this device.")
        case .authorizationCanceled:
            return ("not_determined", "Screen Time authorization request was canceled.")
        case .invalidAccountType:
            return ("denied", "The active Apple Account cannot authorize individual Screen Time controls.")
        case .invalidArgument:
            return ("unsupported", "Invalid Family Controls authorization request.")
        case .authenticationMethodUnavailable:
            return ("denied", "Set a device passcode or Face ID/Touch ID to authorize Screen Time.")
        case .networkError:
            return ("not_determined", "An internet connection is required to verify Screen Time authorization.")
        case .unauthorized:
            return ("denied", "This app is not authorized to use Family Controls.")
        @unknown default:
            return ("denied", "Screen Time authorization failed: \(error.localizedDescription)")
        }
    }

    private func mapGenericAuthorizationError(
        _ error: Error,
        provision: ProvisioningInspectionResult
    ) -> (status: String, detailMessage: String) {
        if provision == .presentPending || isEntitlementRelatedError(error) {
            return (
                "entitlement_pending",
                "com.apple.developer.family-controls entitlement is pending approval on Team U3YT2CXH58 (\(error.localizedDescription))."
            )
        }
        return ("denied", error.localizedDescription)
    }

    private func isEntitlementRelatedError(_ error: Error) -> Bool {
        let nsError = error as NSError
        let combined = "\(nsError.domain) \(nsError.localizedDescription) \(String(describing: error))".lowercased()
        if combined.contains("entitlement")
            || combined.contains("com.apple.developer.family-controls")
            || combined.contains("provisioning")
            || combined.contains("missing required") {
            return true
        }
        // Apple's FamilyControls helper often surfaces NSError domain FamilyControls.FamilyControlsError code 0 or 2 when unsigned/unentitled
        if nsError.domain.lowercased().contains("familycontrols") && (nsError.code == 0 || nsError.code == 2) {
            return true
        }
        return false
    }

    private func scheduleDurationMinutes(_ schedule: PersistedScheduleRecord) -> Int {
        let startTotal = schedule.startHour * 60 + schedule.startMinute
        let endTotal = schedule.endHour * 60 + schedule.endMinute
        if endTotal == startTotal {
            return 0
        }
        if endTotal > startTotal {
            return endTotal - startTotal
        }
        return (24 * 60 - startTotal) + endTotal
    }

    private func isScheduleCurrentlyActive(_ schedule: PersistedScheduleRecord, at date: Date = Date()) -> Bool {
        let calendar = Calendar.current
        let hour = calendar.component(.hour, from: date)
        let minute = calendar.component(.minute, from: date)
        let currentMinutes = hour * 60 + minute
        let startMinutes = schedule.startHour * 60 + schedule.startMinute
        let endMinutes = schedule.endHour * 60 + schedule.endMinute
        // 0 = Sunday .. 6 = Saturday
        let todayIndex = calendar.component(.weekday, from: date) - 1

        if startMinutes < endMinutes {
            let dayMatches = schedule.daysOfWeek.isEmpty || schedule.daysOfWeek.contains(todayIndex)
            return dayMatches && currentMinutes >= startMinutes && currentMinutes < endMinutes
        } else if startMinutes > endMinutes {
            // Crosses midnight (e.g. 22:30 - 07:00)
            if currentMinutes >= startMinutes {
                return schedule.daysOfWeek.isEmpty || schedule.daysOfWeek.contains(todayIndex)
            } else if currentMinutes < endMinutes {
                let yesterdayIndex = (todayIndex + 6) % 7
                return schedule.daysOfWeek.isEmpty || schedule.daysOfWeek.contains(yesterdayIndex)
            }
            return false
        }
        return false
    }
}
