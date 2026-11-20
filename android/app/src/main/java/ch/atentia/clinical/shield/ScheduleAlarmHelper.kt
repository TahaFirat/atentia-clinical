package ch.atentia.clinical.shield

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import ch.atentia.clinical.shield.engine.FocusSchedule
import ch.atentia.clinical.shield.engine.ScheduleEvaluator
import java.util.Calendar
import java.util.TimeZone

object ScheduleAlarmHelper {
    const val ACTION_SESSION_EXPIRED = "ch.atentia.clinical.shield.ACTION_SESSION_EXPIRED"
    const val ACTION_SCHEDULE_BOUNDARY = "ch.atentia.clinical.shield.ACTION_SCHEDULE_BOUNDARY"

    private const val REQ_SESSION_END = 7201
    private const val REQ_SCHEDULE_BOUNDARY = 7202

    fun scheduleSessionEndAlarm(context: Context, endTimestampMs: Long) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val pi = buildReceiverPendingIntent(context, ACTION_SESSION_EXPIRED, REQ_SESSION_END)
        alarmManager.cancel(pi)
        if (endTimestampMs > System.currentTimeMillis()) {
            setAlarmCompat(alarmManager, endTimestampMs, pi)
        }
    }

    fun cancelSessionEndAlarm(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val pi = buildReceiverPendingIntent(context, ACTION_SESSION_EXPIRED, REQ_SESSION_END)
        alarmManager.cancel(pi)
    }

    fun scheduleNextBoundaryAlarm(
        context: Context,
        schedules: List<FocusSchedule>,
        nowMs: Long = System.currentTimeMillis()
    ) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val pi = buildReceiverPendingIntent(context, ACTION_SCHEDULE_BOUNDARY, REQ_SCHEDULE_BOUNDARY)
        alarmManager.cancel(pi)

        val nextBoundaryMs = findNextScheduleBoundaryMs(schedules, nowMs) ?: return
        setAlarmCompat(alarmManager, nextBoundaryMs, pi)
    }

    internal fun findNextScheduleBoundaryMs(
        schedules: List<FocusSchedule>,
        nowMs: Long
    ): Long? {
        val activeSchedules = schedules.filter {
            it.enabled &&
                it.blockedPackages.isNotEmpty() &&
                ScheduleEvaluator.normalizeDaysOfWeek(it.daysOfWeek).isNotEmpty() &&
                ScheduleEvaluator.isValidTime(it.startHour, it.startMinute) &&
                ScheduleEvaluator.isValidTime(it.endHour, it.endMinute)
        }
        if (activeSchedules.isEmpty()) return null

        val cal = Calendar.getInstance(TimeZone.getDefault())
        var earliest: Long? = null

        for (dayOffset in 0..7) {
            cal.timeInMillis = nowMs
            cal.add(Calendar.DAY_OF_YEAR, dayOffset)
            val jsDay = ScheduleEvaluator.jsDayFromCalendarDay(cal.get(Calendar.DAY_OF_WEEK))
            val prevJsDay = (jsDay + 6) % 7

            for (schedule in activeSchedules) {
                val normalizedDays = ScheduleEvaluator.normalizeDaysOfWeek(schedule.daysOfWeek)
                val startMin = schedule.startHour * 60 + schedule.startMinute
                val endMin = schedule.endHour * 60 + schedule.endMinute

                if (jsDay in normalizedDays) {
                    val startCandidate = timestampForDayTime(cal, schedule.startHour, schedule.startMinute)
                    if (startCandidate > nowMs && (earliest == null || startCandidate < earliest)) {
                        earliest = startCandidate
                    }
                    if (startMin <= endMin) {
                        val endCandidate = timestampForDayTime(cal, schedule.endHour, schedule.endMinute)
                        if (endCandidate > nowMs && (earliest == null || endCandidate < earliest)) {
                            earliest = endCandidate
                        }
                    }
                }
                if (startMin > endMin && prevJsDay in normalizedDays) {
                    val overnightEndCandidate = timestampForDayTime(cal, schedule.endHour, schedule.endMinute)
                    if (overnightEndCandidate > nowMs && (earliest == null || overnightEndCandidate < earliest)) {
                        earliest = overnightEndCandidate
                    }
                }
            }
            if (earliest != null) break
        }
        return earliest
    }

    private fun timestampForDayTime(baseDayCal: Calendar, hour: Int, minute: Int): Long {
        val copy = baseDayCal.clone() as Calendar
        copy.set(Calendar.HOUR_OF_DAY, hour)
        copy.set(Calendar.MINUTE, minute)
        copy.set(Calendar.SECOND, 0)
        copy.set(Calendar.MILLISECOND, 0)
        return copy.timeInMillis
    }

    private fun buildReceiverPendingIntent(
        context: Context,
        action: String,
        requestCode: Int
    ): PendingIntent {
        val intent = Intent(context.applicationContext, ScheduleAlarmReceiver::class.java).apply {
            this.action = action
        }
        return PendingIntent.getBroadcast(
            context.applicationContext,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun setAlarmCompat(alarmManager: AlarmManager, triggerAtMs: Long, pi: PendingIntent) {
        try {
            val canExact = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                alarmManager.canScheduleExactAlarms()
            } else {
                true
            }
            if (canExact) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            }
        } catch (_: SecurityException) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
        }
    }
}
