package ch.atentia.clinical.shield.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

class ScheduleEvaluatorTest {

    @Test
    fun jsDayFromCalendarDay_mapsAllDaysAccurately() {
        assertEquals(0, ScheduleEvaluator.jsDayFromCalendarDay(Calendar.SUNDAY))
        assertEquals(1, ScheduleEvaluator.jsDayFromCalendarDay(Calendar.MONDAY))
        assertEquals(2, ScheduleEvaluator.jsDayFromCalendarDay(Calendar.TUESDAY))
        assertEquals(3, ScheduleEvaluator.jsDayFromCalendarDay(Calendar.WEDNESDAY))
        assertEquals(4, ScheduleEvaluator.jsDayFromCalendarDay(Calendar.THURSDAY))
        assertEquals(5, ScheduleEvaluator.jsDayFromCalendarDay(Calendar.FRIDAY))
        assertEquals(6, ScheduleEvaluator.jsDayFromCalendarDay(Calendar.SATURDAY))
    }

    @Test
    fun normalizeDaysOfWeek_mapsSevenToZeroAndDropsOutOfRange() {
        val normalized = ScheduleEvaluator.normalizeDaysOfWeek(listOf(-1, 0, 1, 5, 7, 8))
        assertEquals(setOf(0, 1, 5), normalized)
    }

    @Test
    fun sameDayWindow_respectsInclusiveStartAndExclusiveEnd() {
        val schedule = FocusSchedule(
            id = "work",
            label = "Deep Work",
            startHour = 9,
            startMinute = 0,
            endHour = 17,
            endMinute = 0,
            daysOfWeek = setOf(1, 2, 3, 4, 5),
            enabled = true,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )

        assertFalse(ScheduleEvaluator.isScheduleActive(schedule, dayOfWeek0To6 = 1, minuteOfDay = 8 * 60 + 59))
        assertTrue(ScheduleEvaluator.isScheduleActive(schedule, dayOfWeek0To6 = 1, minuteOfDay = 9 * 60))
        assertTrue(ScheduleEvaluator.isScheduleActive(schedule, dayOfWeek0To6 = 1, minuteOfDay = 16 * 60 + 59))
        assertFalse(ScheduleEvaluator.isScheduleActive(schedule, dayOfWeek0To6 = 1, minuteOfDay = 17 * 60))
        assertFalse(ScheduleEvaluator.isScheduleActive(schedule, dayOfWeek0To6 = 6, minuteOfDay = 12 * 60))
    }

    @Test
    fun overnightWindow_handlesWeekdayNightTailsAcrossMidnight() {
        val nightSchedule = FocusSchedule(
            id = "night",
            label = "Sleep Protocol",
            startHour = 23,
            startMinute = 0,
            endHour = 7,
            endMinute = 0,
            daysOfWeek = setOf(1, 2, 3, 4, 5), // Mon-Fri nights
            enabled = true,
            strictMode = true,
            blockedPackages = setOf("com.instagram.android")
        )

        // Monday 23:30 -> active
        assertTrue(ScheduleEvaluator.isScheduleActive(nightSchedule, dayOfWeek0To6 = 1, minuteOfDay = 23 * 60 + 30))
        // Tuesday 02:00 (Monday night tail) -> active
        assertTrue(ScheduleEvaluator.isScheduleActive(nightSchedule, dayOfWeek0To6 = 2, minuteOfDay = 2 * 60))
        // Saturday 02:00 (Friday night tail) -> active
        assertTrue(ScheduleEvaluator.isScheduleActive(nightSchedule, dayOfWeek0To6 = 6, minuteOfDay = 2 * 60))
        // Saturday 07:00 -> inactive (exclusive end)
        assertFalse(ScheduleEvaluator.isScheduleActive(nightSchedule, dayOfWeek0To6 = 6, minuteOfDay = 7 * 60))
        // Saturday 23:30 -> inactive (Saturday night not selected)
        assertFalse(ScheduleEvaluator.isScheduleActive(nightSchedule, dayOfWeek0To6 = 6, minuteOfDay = 23 * 60 + 30))
        // Monday 02:00 -> inactive (Sunday night not selected)
        assertFalse(ScheduleEvaluator.isScheduleActive(nightSchedule, dayOfWeek0To6 = 1, minuteOfDay = 2 * 60))
    }

    @Test
    fun disabledOrEmptySchedule_isNeverActive() {
        val disabled = FocusSchedule(
            id = "d",
            label = "Off",
            startHour = 0,
            startMinute = 0,
            endHour = 0,
            endMinute = 0,
            daysOfWeek = setOf(0, 1, 2, 3, 4, 5, 6),
            enabled = false,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )
        assertFalse(ScheduleEvaluator.isScheduleActive(disabled, 1, 600))

        val emptyApps = disabled.copy(enabled = true, blockedPackages = emptySet())
        assertFalse(ScheduleEvaluator.isScheduleActive(emptyApps, 1, 600))

        val fullDay = disabled.copy(enabled = true)
        assertTrue(ScheduleEvaluator.isScheduleActive(fullDay, 1, 600))
    }

    @Test
    fun remainingSecondsForSchedule_computesSameDayAndOvernightRemaining() {
        val overnight = FocusSchedule(
            id = "night",
            label = "Sleep",
            startHour = 23,
            startMinute = 0,
            endHour = 7,
            endMinute = 0,
            daysOfWeek = setOf(1),
            enabled = true,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )
        // At 23:30:00 -> 7h30m = 27000s left
        assertEquals(
            27_000L,
            ScheduleEvaluator.remainingSecondsForSchedule(overnight, minuteOfDay = 23 * 60 + 30, secondOfMinute = 0)
        )
        // At 06:59:15 -> 45s left
        assertEquals(
            45L,
            ScheduleEvaluator.remainingSecondsForSchedule(overnight, minuteOfDay = 6 * 60 + 59, secondOfMinute = 15)
        )
    }

    @Test
    fun isScheduleActive_andFindActiveSchedules_normalizeDay7ToSundayDirectly() {
        val sundayDay7Schedule = FocusSchedule(
            id = "sunday-7",
            label = "Sunday Protocol",
            startHour = 9,
            startMinute = 0,
            endHour = 17,
            endMinute = 0,
            daysOfWeek = setOf(7),
            enabled = true,
            strictMode = true,
            blockedPackages = setOf("com.instagram.android")
        )

        assertTrue(ScheduleEvaluator.isScheduleActive(sundayDay7Schedule, dayOfWeek0To6 = 0, minuteOfDay = 10 * 60))
        assertFalse(ScheduleEvaluator.isScheduleActive(sundayDay7Schedule, dayOfWeek0To6 = 1, minuteOfDay = 10 * 60))

        val active = ScheduleEvaluator.findActiveSchedules(
            schedules = listOf(sundayDay7Schedule),
            dayOfWeek0To6 = 0,
            minuteOfDay = 10 * 60
        )
        assertEquals(1, active.size)
        assertEquals("sunday-7", active.first().id)

        val overnightDay7 = sundayDay7Schedule.copy(startHour = 23, startMinute = 0, endHour = 7, endMinute = 0)
        // Monday 02:00 is Sunday night's overnight tail
        assertTrue(ScheduleEvaluator.isScheduleActive(overnightDay7, dayOfWeek0To6 = 1, minuteOfDay = 2 * 60))
    }
}
