package ch.atentia.clinical.shield.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BlockingEngineTest {

    private val engine = BlockingEngine(debounceMs = 1500L)

    @Test
    fun activeSession_blocksSelectedAppAndComputesRemainingSeconds() {
        val nowMs = 1_700_000_000_000L
        val session = ActiveSession(
            sessionId = "sess-1",
            durationMinutes = 25,
            endTimestampMs = nowMs + 120_500L,
            strictMode = true,
            blockedPackages = setOf("com.instagram.android"),
            label = "Cognitive Deep Block"
        )
        val state = ShieldPersistedState(activeSession = session)

        val (updated, decision) = engine.evaluateForeground(
            state = state,
            foregroundPackage = "com.instagram.android",
            nowMs = nowMs,
            dayOfWeek0To6 = 2,
            minuteOfDay = 600,
            secondOfMinute = 0
        )

        assertTrue(decision is BlockDecision.Block)
        val block = decision as BlockDecision.Block
        assertEquals("com.instagram.android", block.blockedPackage)
        assertEquals("Cognitive Deep Block", block.reasonLabel)
        assertTrue(block.strictMode)
        assertEquals(120L, block.remainingSeconds)
        assertEquals("sess-1", block.activeSessionId)
        assertEquals(1, updated.blockedAttemptCount)
        assertEquals(nowMs, updated.lastBlockedTimestampMs)
    }

    @Test
    fun expiredSession_isAutoPrunedAndAllowsForegroundApp() {
        val nowMs = 1_700_000_100_000L
        val expiredSession = ActiveSession(
            sessionId = "sess-expired",
            durationMinutes = 10,
            endTimestampMs = nowMs, // <= nowMs means expired
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )
        val state = ShieldPersistedState(activeSession = expiredSession)

        val (updated, decision) = engine.evaluateForeground(
            state = state,
            foregroundPackage = "com.instagram.android",
            nowMs = nowMs,
            dayOfWeek0To6 = 2,
            minuteOfDay = 600,
            secondOfMinute = 0
        )

        assertEquals(BlockDecision.Allow, decision)
        assertNull(updated.activeSession)

        val status = engine.computeStatus(updated, nowMs, 2, 600, 0)
        assertFalse(status.active)
        assertNull(status.activeSessionId)
    }

    @Test
    fun selfSystemAndExemptPackages_areNeverBlocked() {
        val nowMs = 1_700_000_000_000L
        val session = ActiveSession(
            sessionId = "sess-exempt",
            durationMinutes = 15,
            endTimestampMs = nowMs + 60_000L,
            strictMode = true,
            // Even if passed directly into session set, engine must refuse to block
            blockedPackages = setOf(
                "ch.atentia.clinical",
                "com.android.systemui",
                "com.google.android.apps.nexuslauncher",
                "com.google.android.inputmethod.latin"
            )
        )
        val state = ShieldPersistedState(activeSession = session)
        val exempt = setOf(
            "com.google.android.apps.nexuslauncher",
            "com.google.android.inputmethod.latin"
        )

        for (pkg in session.blockedPackages) {
            val (_, decision) = engine.evaluateForeground(
                state = state,
                foregroundPackage = pkg,
                nowMs = nowMs,
                dayOfWeek0To6 = 2,
                minuteOfDay = 600,
                secondOfMinute = 0,
                systemExemptPackages = exempt
            )
            assertEquals("Expected Allow for $pkg", BlockDecision.Allow, decision)
        }
    }

    @Test
    fun debounce_preventsAttemptInflationWithin1500msAndAllowsAfter() {
        val t0 = 1_700_000_000_000L
        val session = ActiveSession(
            sessionId = "sess-debounce",
            durationMinutes = 20,
            endTimestampMs = t0 + 300_000L,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )
        val initial = ShieldPersistedState(activeSession = session)

        val (afterFirst, d1) = engine.evaluateForeground(
            state = initial,
            foregroundPackage = "com.instagram.android",
            nowMs = t0,
            dayOfWeek0To6 = 1,
            minuteOfDay = 600,
            secondOfMinute = 0
        )
        assertTrue(d1 is BlockDecision.Block)
        assertEquals(1, afterFirst.blockedAttemptCount)

        // 500ms later -> debounced, count remains 1
        val (afterDebounce, d2) = engine.evaluateForeground(
            state = afterFirst,
            foregroundPackage = "com.instagram.android",
            nowMs = t0 + 500L,
            dayOfWeek0To6 = 1,
            minuteOfDay = 600,
            secondOfMinute = 0
        )
        assertEquals(BlockDecision.Debounced, d2)
        assertEquals(1, afterDebounce.blockedAttemptCount)

        // 1500ms later -> blocks again, count becomes 2
        val (afterCooldown, d3) = engine.evaluateForeground(
            state = afterDebounce,
            foregroundPackage = "com.instagram.android",
            nowMs = t0 + 1500L,
            dayOfWeek0To6 = 1,
            minuteOfDay = 600,
            secondOfMinute = 1
        )
        assertTrue(d3 is BlockDecision.Block)
        assertEquals(2, afterCooldown.blockedAttemptCount)
    }

    @Test
    fun activeSchedule_blocksWhenNoManualSessionAndExposesScheduleSessionId() {
        val nowMs = 1_700_000_000_000L
        val schedule = FocusSchedule(
            id = "morning-clinic",
            label = "Morning Focus",
            startHour = 8,
            startMinute = 0,
            endHour = 12,
            endMinute = 0,
            daysOfWeek = setOf(1, 2, 3),
            enabled = true,
            strictMode = true,
            blockedPackages = setOf("com.instagram.android")
        )
        val state = ShieldPersistedState(schedules = listOf(schedule))

        val snapshot = engine.computeStatus(
            state = state,
            nowMs = nowMs,
            dayOfWeek0To6 = 1,
            minuteOfDay = 9 * 60,
            secondOfMinute = 0
        )
        assertTrue(snapshot.active)
        assertEquals("schedule:morning-clinic", snapshot.activeSessionId)
        assertTrue(snapshot.strictMode)
        assertEquals(10_800L, snapshot.remainingSeconds)

        val (updated, decision) = engine.evaluateForeground(
            state = state,
            foregroundPackage = "com.instagram.android",
            nowMs = nowMs,
            dayOfWeek0To6 = 1,
            minuteOfDay = 9 * 60,
            secondOfMinute = 0
        )
        assertTrue(decision is BlockDecision.Block)
        assertEquals(1, updated.blockedAttemptCount)
    }

    @Test
    fun hasMonitorableWork_andAuthorizationStatusTransitions() {
        val nowMs = 1_700_000_000_000L
        val emptyState = ShieldPersistedState()
        assertFalse(engine.hasMonitorableWork(emptyState, nowMs))

        val disabledSchedule = FocusSchedule(
            id = "s1",
            label = "Disabled",
            startHour = 9,
            startMinute = 0,
            endHour = 10,
            endMinute = 0,
            daysOfWeek = setOf(1),
            enabled = false,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )
        assertFalse(engine.hasMonitorableWork(ShieldPersistedState(schedules = listOf(disabledSchedule)), nowMs))
        assertTrue(
            engine.hasMonitorableWork(
                ShieldPersistedState(schedules = listOf(disabledSchedule.copy(enabled = true))),
                nowMs
            )
        )

        assertEquals(
            "not_determined",
            engine.resolveAuthorizationStatus(usageStatsGranted = false, overlayGranted = false, hasRequestedAuth = false)
        )
        assertEquals(
            "denied",
            engine.resolveAuthorizationStatus(usageStatsGranted = true, overlayGranted = false, hasRequestedAuth = true)
        )
        assertEquals(
            "approved",
            engine.resolveAuthorizationStatus(usageStatsGranted = true, overlayGranted = true, hasRequestedAuth = true)
        )
    }

    @Test
    fun overlappingManualSessionAndActiveSchedule_unionsPackagesAndEnforcesStrictMode() {
        val nowMs = 1_700_000_000_000L
        val session = ActiveSession(
            sessionId = "sess-manual",
            durationMinutes = 10,
            endTimestampMs = nowMs + 600_000L,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android"),
            label = "Manual Focus"
        )
        val schedule = FocusSchedule(
            id = "workday",
            label = "Workday Block",
            startHour = 8,
            startMinute = 0,
            endHour = 17,
            endMinute = 0,
            daysOfWeek = setOf(1, 2, 3, 4, 5),
            enabled = true,
            strictMode = true,
            blockedPackages = setOf("com.instagram.android", "com.zhiliaoapp.musically")
        )
        val state = ShieldPersistedState(
            activeSession = session,
            schedules = listOf(schedule)
        )

        val snapshot = engine.computeStatus(
            state = state,
            nowMs = nowMs,
            dayOfWeek0To6 = 2,
            minuteOfDay = 10 * 60,
            secondOfMinute = 0
        )
        assertTrue(snapshot.active)
        assertEquals("sess-manual", snapshot.activeSessionId)
        assertEquals(600L, snapshot.remainingSeconds)
        assertEquals("Manual Focus", snapshot.activeLabel)
        assertTrue(snapshot.strictMode)
        assertEquals(
            setOf("com.instagram.android", "com.zhiliaoapp.musically"),
            snapshot.activeBlockedPackages
        )

        // App covered ONLY by active schedule must still be blocked with strictMode=true and schedule's label/end
        val (afterTikTok, tikTokDecision) = engine.evaluateForeground(
            state = state,
            foregroundPackage = "com.zhiliaoapp.musically",
            nowMs = nowMs,
            dayOfWeek0To6 = 2,
            minuteOfDay = 10 * 60,
            secondOfMinute = 0
        )
        assertTrue(tikTokDecision is BlockDecision.Block)
        val tikTokBlock = tikTokDecision as BlockDecision.Block
        assertEquals("com.zhiliaoapp.musically", tikTokBlock.blockedPackage)
        assertTrue(tikTokBlock.strictMode)
        assertEquals("Workday Block", tikTokBlock.reasonLabel)
        assertEquals(7L * 3600L, tikTokBlock.remainingSeconds)
        assertEquals(1, afterTikTok.blockedAttemptCount)

        // App covered by manual session also inherits strictMode=true from overlapping strict schedule
        val (_, igDecision) = engine.evaluateForeground(
            state = afterTikTok,
            foregroundPackage = "com.instagram.android",
            nowMs = nowMs + 100L,
            dayOfWeek0To6 = 2,
            minuteOfDay = 10 * 60,
            secondOfMinute = 0
        )
        assertTrue(igDecision is BlockDecision.Block)
        val igBlock = igDecision as BlockDecision.Block
        assertTrue(igBlock.strictMode)
        assertEquals("Manual Focus", igBlock.reasonLabel)
        assertEquals(599L, igBlock.remainingSeconds)
    }

    @Test
    fun debounce_isScopedPerPackageAndAllowsAlternatingAppsWithin1500ms() {
        val t0 = 1_700_000_000_000L
        val session = ActiveSession(
            sessionId = "sess-multi",
            durationMinutes = 20,
            endTimestampMs = t0 + 300_000L,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android", "com.zhiliaoapp.musically")
        )
        val initial = ShieldPersistedState(activeSession = session)

        // 1. Instagram at t0 -> Block (count = 1)
        val (s1, d1) = engine.evaluateForeground(
            state = initial,
            foregroundPackage = "com.instagram.android",
            nowMs = t0,
            dayOfWeek0To6 = 1,
            minuteOfDay = 600,
            secondOfMinute = 0
        )
        assertTrue(d1 is BlockDecision.Block)
        assertEquals(1, s1.blockedAttemptCount)

        // 2. Instagram again at t0 + 500ms -> Debounced (count stays 1)
        val (s1Debounced, d1Debounced) = engine.evaluateForeground(
            state = s1,
            foregroundPackage = "com.instagram.android",
            nowMs = t0 + 500L,
            dayOfWeek0To6 = 1,
            minuteOfDay = 600,
            secondOfMinute = 0
        )
        assertEquals(BlockDecision.Debounced, d1Debounced)
        assertEquals(1, s1Debounced.blockedAttemptCount)

        // 3. TikTok at t0 + 500ms -> Block (count = 2)
        val (s2, d2) = engine.evaluateForeground(
            state = s1Debounced,
            foregroundPackage = "com.zhiliaoapp.musically",
            nowMs = t0 + 500L,
            dayOfWeek0To6 = 1,
            minuteOfDay = 600,
            secondOfMinute = 0
        )
        assertTrue(d2 is BlockDecision.Block)
        assertEquals("com.zhiliaoapp.musically", (d2 as BlockDecision.Block).blockedPackage)
        assertEquals(2, s2.blockedAttemptCount)
        assertEquals("com.zhiliaoapp.musically", s2.lastBlockedPackage)

        // 4. TikTok again at t0 + 1000ms -> Debounced (count stays 2)
        val (s2Debounced, d2Debounced) = engine.evaluateForeground(
            state = s2,
            foregroundPackage = "com.zhiliaoapp.musically",
            nowMs = t0 + 1000L,
            dayOfWeek0To6 = 1,
            minuteOfDay = 600,
            secondOfMinute = 1
        )
        assertEquals(BlockDecision.Debounced, d2Debounced)
        assertEquals(2, s2Debounced.blockedAttemptCount)
    }

    @Test
    fun hasMonitorableWork_rejectsInvalidScheduleTimesAndOutOfRangeDays() {
        val nowMs = 1_700_000_000_000L
        val invalidStartHour = FocusSchedule(
            id = "bad-hour",
            label = "Invalid",
            startHour = 25,
            startMinute = 0,
            endHour = 10,
            endMinute = 0,
            daysOfWeek = setOf(1),
            enabled = true,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )
        assertFalse(engine.hasMonitorableWork(ShieldPersistedState(schedules = listOf(invalidStartHour)), nowMs))

        val invalidEndMinute = invalidStartHour.copy(startHour = 9, endMinute = 60)
        assertFalse(engine.hasMonitorableWork(ShieldPersistedState(schedules = listOf(invalidEndMinute)), nowMs))

        val outOfRangeDays = invalidStartHour.copy(startHour = 9, daysOfWeek = setOf(-1, 8))
        assertFalse(engine.hasMonitorableWork(ShieldPersistedState(schedules = listOf(outOfRangeDays)), nowMs))

        val daySevenNormalized = invalidStartHour.copy(startHour = 9, daysOfWeek = setOf(7))
        assertTrue(engine.hasMonitorableWork(ShieldPersistedState(schedules = listOf(daySevenNormalized)), nowMs))
    }
}
