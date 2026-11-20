package ch.atentia.clinical.shield

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import ch.atentia.clinical.shield.engine.BlockingEngine

class ScheduleAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
        if (context == null || intent == null) return
        val nowMs = System.currentTimeMillis()
        val store = ShieldStateStore(context)
        val engine = BlockingEngine()
        val state = store.pruneExpiredSessionAtomic(nowMs, engine)

        ScheduleAlarmHelper.scheduleNextBoundaryAlarm(context, state.schedules, nowMs)

        if (engine.hasMonitorableWork(state, nowMs)) {
            try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, AppMonitorService::class.java)
                )
            } catch (_: Exception) {
                // Ignore background FGS restriction if OS denies
            }
        } else {
            context.stopService(Intent(context, AppMonitorService::class.java))
        }
    }
}
