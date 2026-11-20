package ch.atentia.clinical.shield

import android.content.Context
import android.content.SharedPreferences
import ch.atentia.clinical.shield.engine.ActiveSession
import ch.atentia.clinical.shield.engine.BlockDecision
import ch.atentia.clinical.shield.engine.BlockingEngine
import ch.atentia.clinical.shield.engine.FocusSchedule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.mockito.Mockito.anyInt
import org.mockito.Mockito.anyString
import org.mockito.Mockito.`when`
import org.mockito.Mockito.mock

class ShieldStateStoreTest {

    private lateinit var store: ShieldStateStore
    private lateinit var fakePrefs: InMemorySharedPreferences
    private val engine = BlockingEngine(debounceMs = 1500L)

    @Before
    fun setUp() {
        fakePrefs = InMemorySharedPreferences()
        val mockContext = mock(Context::class.java)
        `when`(mockContext.applicationContext).thenReturn(mockContext)
        `when`(mockContext.packageName).thenReturn("ch.atentia.clinical")
        `when`(mockContext.getSharedPreferences(anyString(), anyInt())).thenReturn(fakePrefs)
        store = ShieldStateStore(mockContext)
    }

    @Test
    fun saveAndLoad_roundTripsSessionAndSchedules() {
        val nowMs = 1_700_000_000_000L
        val session = ActiveSession(
            sessionId = "sess-rt",
            durationMinutes = 30,
            endTimestampMs = nowMs + 1_800_000L,
            strictMode = true,
            blockedPackages = setOf("com.instagram.android"),
            label = "Clinical Deep Work"
        )
        val schedule = FocusSchedule(
            id = "sched-1",
            label = "Evening Wind-Down",
            startHour = 22,
            startMinute = 0,
            endHour = 7,
            endMinute = 0,
            daysOfWeek = setOf(0, 1, 2, 3, 4),
            enabled = true,
            strictMode = false,
            blockedPackages = setOf("com.zhiliaoapp.musically")
        )

        store.saveActiveSession(session, resetAttemptStats = true)
        store.saveSchedules(listOf(schedule))

        val loaded = store.loadState()
        assertNotNull(loaded.activeSession)
        assertEquals("sess-rt", loaded.activeSession?.sessionId)
        assertTrue(loaded.activeSession?.strictMode == true)
        assertEquals(setOf("com.instagram.android"), loaded.activeSession?.blockedPackages)
        assertEquals(1, loaded.schedules.size)
        assertEquals("sched-1", loaded.schedules.first().id)
        assertEquals(setOf(0, 1, 2, 3, 4), loaded.schedules.first().daysOfWeek)
    }

    @Test
    fun evaluateAndPersistForeground_doesNotOverwriteConcurrentSessionStop() {
        val nowMs = 1_700_000_000_000L
        val session = ActiveSession(
            sessionId = "sess-race",
            durationMinutes = 15,
            endTimestampMs = nowMs + 900_000L,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )
        store.saveActiveSession(session, resetAttemptStats = true)

        // Simulate AppMonitorService reading pre-check snapshot
        val (_, snapshot, _) = store.pruneAndComputeStatusAtomic(
            nowMs = nowMs,
            dayOfWeek0To6 = 2,
            minuteOfDay = 600,
            secondOfMinute = 0,
            engine = engine
        )
        assertTrue(snapshot.active)

        // Simulate AtentiaShieldPlugin.stopBlockingSession clearing session while UsageStats query runs
        store.stopSessionAtomic(
            sessionId = "sess-race",
            nowMs = nowMs + 10L,
            dayOfWeek0To6 = 2,
            minuteOfDay = 600,
            secondOfMinute = 0,
            engine = engine
        )

        // Now AppMonitorService calls atomic evaluateAndPersistForeground -> must observe cleared session
        val (finalState, decision) = store.evaluateAndPersistForeground(
            nowMs = nowMs + 20L,
            dayOfWeek0To6 = 2,
            minuteOfDay = 600,
            secondOfMinute = 0,
            foregroundPackage = "com.instagram.android",
            systemExemptPackages = emptySet(),
            selfPackage = "ch.atentia.clinical",
            engine = engine,
            recordAttempt = true
        )

        assertEquals(BlockDecision.Allow, decision)
        assertNull(finalState.activeSession)
        assertNull(store.loadState().activeSession)
        assertEquals(0, store.loadState().blockedAttemptCount)
    }

    @Test
    fun evaluateAndPersistForeground_doesNotResurrectNewSessionStartedConcurrently() {
        val nowMs = 1_700_000_000_000L
        val oldSession = ActiveSession(
            sessionId = "sess-old",
            durationMinutes = 10,
            endTimestampMs = nowMs + 600_000L,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )
        store.saveActiveSession(oldSession, resetAttemptStats = true)

        // Concurrent bridge call replaces session with sess-new
        val newSession = ActiveSession(
            sessionId = "sess-new",
            durationMinutes = 45,
            endTimestampMs = nowMs + 2_700_000L,
            strictMode = true,
            blockedPackages = setOf("com.instagram.android", "com.zhiliaoapp.musically"),
            label = "Strict New"
        )
        store.saveActiveSession(newSession, resetAttemptStats = true)

        val (updated, decision) = store.evaluateAndPersistForeground(
            nowMs = nowMs + 50L,
            dayOfWeek0To6 = 2,
            minuteOfDay = 600,
            secondOfMinute = 0,
            foregroundPackage = "com.zhiliaoapp.musically",
            systemExemptPackages = emptySet(),
            selfPackage = "ch.atentia.clinical",
            engine = engine,
            recordAttempt = true
        )

        assertTrue(decision is BlockDecision.Block)
        assertEquals("sess-new", updated.activeSession?.sessionId)
        assertEquals("sess-new", store.loadState().activeSession?.sessionId)
        assertEquals(1, store.loadState().blockedAttemptCount)
    }

    @Test
    fun evaluateAndPersistForeground_recordAttemptFalseDoesNotInflateAttemptCount() {
        val nowMs = 1_700_000_000_000L
        val session = ActiveSession(
            sessionId = "sess-no-overlay",
            durationMinutes = 15,
            endTimestampMs = nowMs + 900_000L,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )
        store.saveActiveSession(session, resetAttemptStats = true)

        val (updated, decision) = store.evaluateAndPersistForeground(
            nowMs = nowMs,
            dayOfWeek0To6 = 2,
            minuteOfDay = 600,
            secondOfMinute = 0,
            foregroundPackage = "com.instagram.android",
            systemExemptPackages = emptySet(),
            selfPackage = "ch.atentia.clinical",
            engine = engine,
            recordAttempt = false
        )

        assertTrue(decision is BlockDecision.Block)
        assertEquals(0, updated.blockedAttemptCount)
        assertEquals(0, store.loadState().blockedAttemptCount)
        assertNull(store.loadState().lastBlockedTimestampMs)
    }

    @Test
    fun stopSessionAtomic_onlyClearsMatchingSessionId() {
        val nowMs = 1_700_000_000_000L
        val session = ActiveSession(
            sessionId = "sess-A",
            durationMinutes = 15,
            endTimestampMs = nowMs + 900_000L,
            strictMode = false,
            blockedPackages = setOf("com.instagram.android")
        )
        store.saveActiveSession(session, resetAttemptStats = true)

        // Mismatched sessionId must NOT clear sess-A
        val (afterMismatch, snapMismatch, workMismatch) = store.stopSessionAtomic(
            sessionId = "sess-B",
            nowMs = nowMs,
            dayOfWeek0To6 = 2,
            minuteOfDay = 600,
            secondOfMinute = 0,
            engine = engine
        )
        assertNotNull(afterMismatch.activeSession)
        assertTrue(snapMismatch.active)
        assertTrue(workMismatch)

        // Matching sessionId clears sess-A
        val (afterMatch, snapMatch, workMatch) = store.stopSessionAtomic(
            sessionId = "sess-A",
            nowMs = nowMs,
            dayOfWeek0To6 = 2,
            minuteOfDay = 600,
            secondOfMinute = 0,
            engine = engine
        )
        assertNull(afterMatch.activeSession)
        assertFalse(snapMatch.active)
        assertFalse(workMatch)
    }

    private class InMemorySharedPreferences : SharedPreferences {
        private val data = linkedMapOf<String, Any?>()

        override fun getAll(): MutableMap<String, *> = LinkedHashMap(data)

        override fun getString(key: String?, defValue: String?): String? =
            (data[key] as? String) ?: defValue

        @Suppress("UNCHECKED_CAST")
        override fun getStringSet(key: String?, defValues: MutableSet<String>?): MutableSet<String>? =
            (data[key] as? Set<String>)?.toMutableSet() ?: defValues

        override fun getInt(key: String?, defValue: Int): Int =
            (data[key] as? Int) ?: defValue

        override fun getLong(key: String?, defValue: Long): Long =
            (data[key] as? Long) ?: defValue

        override fun getFloat(key: String?, defValue: Float): Float =
            (data[key] as? Float) ?: defValue

        override fun getBoolean(key: String?, defValue: Boolean): Boolean =
            (data[key] as? Boolean) ?: defValue

        override fun contains(key: String?): Boolean = data.containsKey(key)

        override fun edit(): SharedPreferences.Editor = EditorImpl()

        override fun registerOnSharedPreferenceChangeListener(
            listener: SharedPreferences.OnSharedPreferenceChangeListener?
        ) = Unit

        override fun unregisterOnSharedPreferenceChangeListener(
            listener: SharedPreferences.OnSharedPreferenceChangeListener?
        ) = Unit

        private inner class EditorImpl : SharedPreferences.Editor {
            private val pending = linkedMapOf<String, Any?>()
            private val removals = linkedSetOf<String>()
            private var clearAll = false

            override fun putString(key: String, value: String?): SharedPreferences.Editor = apply {
                if (value == null) removals.add(key) else pending[key] = value
            }

            override fun putStringSet(key: String, values: MutableSet<String>?): SharedPreferences.Editor = apply {
                if (values == null) removals.add(key) else pending[key] = LinkedHashSet(values)
            }

            override fun putInt(key: String, value: Int): SharedPreferences.Editor = apply {
                pending[key] = value
            }

            override fun putLong(key: String, value: Long): SharedPreferences.Editor = apply {
                pending[key] = value
            }

            override fun putFloat(key: String, value: Float): SharedPreferences.Editor = apply {
                pending[key] = value
            }

            override fun putBoolean(key: String, value: Boolean): SharedPreferences.Editor = apply {
                pending[key] = value
            }

            override fun remove(key: String): SharedPreferences.Editor = apply {
                removals.add(key)
                pending.remove(key)
            }

            override fun clear(): SharedPreferences.Editor = apply {
                clearAll = true
                pending.clear()
                removals.clear()
            }

            override fun commit(): Boolean {
                if (clearAll) data.clear()
                for (key in removals) data.remove(key)
                data.putAll(pending)
                return true
            }

            override fun apply() {
                commit()
            }
        }
    }
}
