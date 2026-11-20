package ch.atentia.clinical.shield

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import ch.atentia.clinical.shield.engine.BlockingEngine

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
        if (context == null || intent == null) return
        val action = intent.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED &&
            action != Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            return
        }

        val nowMs = System.currentTimeMillis()
        val store = ShieldStateStore(context)
        val engine = BlockingEngine()
        val state = store.pruneExpiredSessionAtomic(nowMs, engine)

        ScheduleAlarmHelper.scheduleNextBoundaryAlarm(context, state.schedules, nowMs)
        state.activeSession?.let {
            ScheduleAlarmHelper.scheduleSessionEndAlarm(context, it.endTimestampMs)
        }

        if (engine.hasMonitorableWork(state, nowMs)) {
            try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, AppMonitorService::class.java)
                )
            } catch (_: Exception) {
                // Safe guard against ForegroundServiceStartNotAllowedException on restricted OEMs
            }
        }
    }
}
