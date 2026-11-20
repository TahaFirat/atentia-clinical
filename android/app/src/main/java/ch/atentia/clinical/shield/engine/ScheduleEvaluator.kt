package ch.atentia.clinical.shield.engine

object ScheduleEvaluator {
    private const val MINUTES_PER_DAY = 1440
    private const val SECONDS_PER_DAY = 86_400L

    /**
     * Maps java.util.Calendar.DAY_OF_WEEK (1=Sunday..7=Saturday) to JS Date.getDay() (0=Sunday..6=Saturday).
     */
    fun jsDayFromCalendarDay(calendarDayOfWeek: Int): Int {
        return ((calendarDayOfWeek - 1) % 7 + 7) % 7
    }

    /**
     * Normalizes JS day-of-week entries (0=Sunday..6=Saturday, plus defensive 7->0).
     */
    fun normalizeDaysOfWeek(rawDays: Collection<Int>): Set<Int> {
        val normalized = linkedSetOf<Int>()
        for (day in rawDays) {
            when (day) {
                in 0..6 -> normalized.add(day)
                7 -> normalized.add(0)
            }
        }
        return normalized
    }

    fun isValidTime(hour: Int, minute: Int): Boolean {
        return hour in 0..23 && minute in 0..59
    }

    fun isScheduleActive(
        schedule: FocusSchedule,
        dayOfWeek0To6: Int,
        minuteOfDay: Int
    ): Boolean {
        if (!schedule.enabled || schedule.blockedPackages.isEmpty() || schedule.daysOfWeek.isEmpty()) {
            return false
        }
        if (!isValidTime(schedule.startHour, schedule.startMinute) ||
            !isValidTime(schedule.endHour, schedule.endMinute)
        ) {
            return false
        }
        if (dayOfWeek0To6 !in 0..6 || minuteOfDay !in 0 until MINUTES_PER_DAY) {
            return false
        }
        val normalizedDays = normalizeDaysOfWeek(schedule.daysOfWeek)
        if (normalizedDays.isEmpty()) {
            return false
        }

        val startMin = schedule.startHour * 60 + schedule.startMinute
        val endMin = schedule.endHour * 60 + schedule.endMinute

        return when {
            startMin == endMin -> dayOfWeek0To6 in normalizedDays
            startMin < endMin -> {
                dayOfWeek0To6 in normalizedDays && minuteOfDay in startMin until endMin
            }
            else -> {
                // Overnight window (e.g., 23:00 -> 07:00)
                when {
                    minuteOfDay >= startMin -> dayOfWeek0To6 in normalizedDays
                    minuteOfDay < endMin -> {
                        val yesterday = (dayOfWeek0To6 + 6) % 7
                        yesterday in normalizedDays
                    }
                    else -> false
                }
            }
        }
    }

    fun remainingSecondsForSchedule(
        schedule: FocusSchedule,
        minuteOfDay: Int,
        secondOfMinute: Int
    ): Long {
        if (!isValidTime(schedule.startHour, schedule.startMinute) ||
            !isValidTime(schedule.endHour, schedule.endMinute)
        ) {
            return 0L
        }
        val clampedMinute = minuteOfDay.coerceIn(0, MINUTES_PER_DAY - 1)
        val clampedSecond = secondOfMinute.coerceIn(0, 59)
        val currentSec = clampedMinute * 60L + clampedSecond

        val startMin = schedule.startHour * 60 + schedule.startMinute
        val endMin = schedule.endHour * 60 + schedule.endMinute

        if (startMin == endMin) {
            val remaining = SECONDS_PER_DAY - currentSec
            return if (remaining > 0L) remaining else SECONDS_PER_DAY
        }

        val endSec = endMin * 60L
        val targetSec = when {
            startMin < endMin -> endSec
            clampedMinute >= startMin -> endSec + SECONDS_PER_DAY
            else -> endSec
        }
        return (targetSec - currentSec).coerceAtLeast(0L)
    }

    fun findActiveSchedules(
        schedules: List<FocusSchedule>,
        dayOfWeek0To6: Int,
        minuteOfDay: Int
    ): List<FocusSchedule> {
        return schedules.filter { isScheduleActive(it, dayOfWeek0To6, minuteOfDay) }
    }
}
