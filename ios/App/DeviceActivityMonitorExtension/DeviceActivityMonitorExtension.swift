import Foundation
import DeviceActivity
import ManagedSettings
import FamilyControls

final class DeviceActivityMonitorExtension: DeviceActivityMonitor {
    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)

        if activity == AtentiaSharedStore.sessionActivityName {
            let state = AtentiaSharedStore.readState()
            guard state.activeSession?.active == true else { return }
            let selection = AtentiaSharedStore.loadSelection()
            guard AtentiaSharedStore.selectionHasTokens(selection) else { return }
            AtentiaSharedStore.applySelection(selection, to: AtentiaSharedStore.sessionStore())
            return
        }

        guard let scheduleId = AtentiaSharedStore.scheduleId(from: activity) else {
            return
        }

        let state = AtentiaSharedStore.readState()
        guard let schedule = state.schedules.first(where: { $0.id == scheduleId && $0.enabled }) else {
            return
        }

        // 0 = Sunday .. 6 = Saturday
        let todayIndex = Calendar.current.component(.weekday, from: Date()) - 1
        let runsToday = schedule.daysOfWeek.isEmpty || schedule.daysOfWeek.contains(todayIndex)
        guard runsToday else { return }

        let selection = AtentiaSharedStore.loadSelection()
        guard AtentiaSharedStore.selectionHasTokens(selection) else { return }

        AtentiaSharedStore.applySelection(selection, to: AtentiaSharedStore.scheduleStore(for: scheduleId))
        AtentiaSharedStore.mutateState { mutableState in
            if !mutableState.activeScheduleIds.contains(scheduleId) {
                mutableState.activeScheduleIds.append(scheduleId)
            }
        }
    }

    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)

        if activity == AtentiaSharedStore.sessionActivityName {
            AtentiaSharedStore.clearSessionShield()
            AtentiaSharedStore.mutateState { mutableState in
                if var session = mutableState.activeSession {
                    session.active = false
                    mutableState.activeSession = session
                }
            }
            return
        }

        guard let scheduleId = AtentiaSharedStore.scheduleId(from: activity) else {
            return
        }

        AtentiaSharedStore.clearScheduleShield(scheduleId: scheduleId)
        AtentiaSharedStore.mutateState { mutableState in
            mutableState.activeScheduleIds.removeAll { $0 == scheduleId }
        }
    }
}
