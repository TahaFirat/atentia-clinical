package ch.atentia.clinical.shield

import android.content.Context
import android.content.SharedPreferences
import ch.atentia.clinical.shield.engine.ActiveSession
import ch.atentia.clinical.shield.engine.BlockDecision
import ch.atentia.clinical.shield.engine.BlockingEngine
import ch.atentia.clinical.shield.engine.BlockingStatusSnapshot
import ch.atentia.clinical.shield.engine.FocusSchedule
import ch.atentia.clinical.shield.engine.PackageAliasResolver
import ch.atentia.clinical.shield.engine.ScheduleEvaluator
import ch.atentia.clinical.shield.engine.ShieldPersistedState
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.TimeZone

class ShieldStateStore(context: Context) {
    private val appContext: Context = context.applicationContext
    private val prefs: SharedPreferences =
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun loadState(): ShieldPersistedState = synchronized(lock) {
        loadStateLocked()
    }

    fun saveActiveSession(session: ActiveSession?, resetAttemptStats: Boolean = false) {
        synchronized(lock) {
            val editor = prefs.edit()
            if (session == null) {
                editor.remove(KEY_ACTIVE_SESSION_JSON)
            } else {
                editor.putString(KEY_ACTIVE_SESSION_JSON, serializeActiveSession(session).toString())
            }
            if (resetAttemptStats) {
                editor.putInt(KEY_BLOCKED_ATTEMPT_COUNT, 0)
                editor.remove(KEY_LAST_BLOCKED_TS)
                editor.remove(KEY_LAST_BLOCKED_PKG)
            }
            editor.commit()
        }
    }

    fun clearActiveSessionIfMatches(sessionId: String?): Boolean = synchronized(lock) {
        val current = parseActiveSession(prefs.getString(KEY_ACTIVE_SESSION_JSON, null))
        if (current == null) {
            return true
        }
        if (!sessionId.isNullOrBlank() && current.sessionId != sessionId) {
            return false
        }
        prefs.edit().remove(KEY_ACTIVE_SESSION_JSON).commit()
        return true
    }

    fun saveSchedules(schedules: List<FocusSchedule>) {
        synchronized(lock) {
            val arr = JSONArray()
            for (schedule in schedules) {
                arr.put(serializeSchedule(schedule))
            }
            prefs.edit().putString(KEY_SCHEDULES_JSON, arr.toString()).commit()
        }
    }

    fun saveStateAfterEvaluation(state: ShieldPersistedState) {
        synchronized(lock) {
            val editor = prefs.edit()
            writeSessionToEditor(editor, state.activeSession)
            writeAttemptStatsToEditor(editor, state)
            editor.commit()
        }
    }

    fun pruneExpiredSessionAtomic(nowMs: Long, engine: BlockingEngine): ShieldPersistedState =
        synchronized(lock) {
            val loaded = loadStateLocked()
            val pruned = engine.pruneExpiredSession(loaded, nowMs)
            if (pruned !== loaded) {
                val editor = prefs.edit()
                writeSessionToEditor(editor, pruned.activeSession)
                editor.commit()
            }
            pruned
        }

    fun pruneAndComputeStatusAtomic(
        nowMs: Long,
        dayOfWeek0To6: Int,
        minuteOfDay: Int,
        secondOfMinute: Int,
        engine: BlockingEngine
    ): Triple<ShieldPersistedState, BlockingStatusSnapshot, Boolean> = synchronized(lock) {
        val loaded = loadStateLocked()
        val pruned = engine.pruneExpiredSession(loaded, nowMs)
        if (pruned !== loaded) {
            val editor = prefs.edit()
            writeSessionToEditor(editor, pruned.activeSession)
            editor.commit()
        }
        val snapshot = engine.computeStatus(
            state = pruned,
            nowMs = nowMs,
            dayOfWeek0To6 = dayOfWeek0To6,
            minuteOfDay = minuteOfDay,
            secondOfMinute = secondOfMinute
        )
        val monitorableWork = engine.hasMonitorableWork(pruned, nowMs)
        Triple(pruned, snapshot, monitorableWork)
    }

    fun evaluateAndPersistForeground(
        nowMs: Long,
        dayOfWeek0To6: Int,
        minuteOfDay: Int,
        secondOfMinute: Int,
        foregroundPackage: String?,
        systemExemptPackages: Set<String>,
        selfPackage: String,
        engine: BlockingEngine,
        recordAttempt: Boolean = true
    ): Pair<ShieldPersistedState, BlockDecision> = synchronized(lock) {
        val loaded = loadStateLocked()
        val (updated, decision) = engine.evaluateForeground(
            state = loaded,
            foregroundPackage = foregroundPackage,
            nowMs = nowMs,
            dayOfWeek0To6 = dayOfWeek0To6,
            minuteOfDay = minuteOfDay,
            secondOfMinute = secondOfMinute,
            systemExemptPackages = systemExemptPackages,
            selfPackage = selfPackage
        )
        val sessionPruned = updated.activeSession !== loaded.activeSession
        val shouldPersistAttempts = decision is BlockDecision.Block && recordAttempt
        if (sessionPruned || shouldPersistAttempts) {
            val editor = prefs.edit()
            if (sessionPruned) {
                writeSessionToEditor(editor, updated.activeSession)
            }
            if (shouldPersistAttempts) {
                writeAttemptStatsToEditor(editor, updated)
            }
            editor.commit()
        }
        if (shouldPersistAttempts) {
            updated to decision
        } else {
            loaded.copy(activeSession = updated.activeSession) to decision
        }
    }

    fun stopSessionAtomic(
        sessionId: String?,
        nowMs: Long,
        dayOfWeek0To6: Int,
        minuteOfDay: Int,
        secondOfMinute: Int,
        engine: BlockingEngine
    ): Triple<ShieldPersistedState, BlockingStatusSnapshot, Boolean> = synchronized(lock) {
        val current = parseActiveSession(prefs.getString(KEY_ACTIVE_SESSION_JSON, null))
        if (current != null && (sessionId.isNullOrBlank() || current.sessionId == sessionId)) {
            prefs.edit().remove(KEY_ACTIVE_SESSION_JSON).commit()
        }
        val loaded = loadStateLocked()
        val pruned = engine.pruneExpiredSession(loaded, nowMs)
        if (pruned !== loaded) {
            val editor = prefs.edit()
            writeSessionToEditor(editor, pruned.activeSession)
            editor.commit()
        }
        val snapshot = engine.computeStatus(
            state = pruned,
            nowMs = nowMs,
            dayOfWeek0To6 = dayOfWeek0To6,
            minuteOfDay = minuteOfDay,
            secondOfMinute = secondOfMinute
        )
        val monitorableWork = engine.hasMonitorableWork(pruned, nowMs)
        Triple(pruned, snapshot, monitorableWork)
    }

    private fun loadStateLocked(): ShieldPersistedState {
        val session = parseActiveSession(prefs.getString(KEY_ACTIVE_SESSION_JSON, null))
        val schedules = parseSchedules(prefs.getString(KEY_SCHEDULES_JSON, null))
        val attemptCount = prefs.getInt(KEY_BLOCKED_ATTEMPT_COUNT, 0).coerceAtLeast(0)
        val rawLastBlocked = prefs.getLong(KEY_LAST_BLOCKED_TS, 0L)
        val lastBlockedTs = if (rawLastBlocked > 0L) rawLastBlocked else null
        val lastBlockedPkg = prefs.getString(KEY_LAST_BLOCKED_PKG, null)?.takeIf { it.isNotBlank() }

        return ShieldPersistedState(
            activeSession = session,
            schedules = schedules,
            blockedAttemptCount = attemptCount,
            lastBlockedTimestampMs = lastBlockedTs,
            lastBlockedPackage = lastBlockedPkg
        )
    }

    private fun writeSessionToEditor(editor: SharedPreferences.Editor, session: ActiveSession?) {
        if (session == null) {
            editor.remove(KEY_ACTIVE_SESSION_JSON)
        } else {
            editor.putString(KEY_ACTIVE_SESSION_JSON, serializeActiveSession(session).toString())
        }
    }

    private fun writeAttemptStatsToEditor(
        editor: SharedPreferences.Editor,
        state: ShieldPersistedState
    ) {
        editor.putInt(KEY_BLOCKED_ATTEMPT_COUNT, state.blockedAttemptCount.coerceAtLeast(0))
        if (state.lastBlockedTimestampMs != null && state.lastBlockedTimestampMs > 0L) {
            editor.putLong(KEY_LAST_BLOCKED_TS, state.lastBlockedTimestampMs)
        } else {
            editor.remove(KEY_LAST_BLOCKED_TS)
        }
        if (!state.lastBlockedPackage.isNullOrBlank()) {
            editor.putString(KEY_LAST_BLOCKED_PKG, state.lastBlockedPackage)
        } else {
            editor.remove(KEY_LAST_BLOCKED_PKG)
        }
    }

    fun getHasRequestedAuth(): Boolean = synchronized(lock) {
        prefs.getBoolean(KEY_HAS_REQUESTED_AUTH, false)
    }

    fun setHasRequestedAuth(requested: Boolean) {
        synchronized(lock) {
            prefs.edit().putBoolean(KEY_HAS_REQUESTED_AUTH, requested).commit()
        }
    }

    fun calendarFields(nowMs: Long = System.currentTimeMillis()): Triple<Int, Int, Int> {
        val cal = Calendar.getInstance(TimeZone.getDefault())
        cal.timeInMillis = nowMs
        val jsDay = ScheduleEvaluator.jsDayFromCalendarDay(cal.get(Calendar.DAY_OF_WEEK))
        val minuteOfDay = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
        val secondOfMinute = cal.get(Calendar.SECOND)
        return Triple(jsDay, minuteOfDay, secondOfMinute)
    }

    private fun serializeActiveSession(session: ActiveSession): JSONObject {
        return JSONObject().apply {
            put("sessionId", session.sessionId)
            put("durationMinutes", session.durationMinutes)
            put("endTimestampMs", session.endTimestampMs)
            put("strictMode", session.strictMode)
            put("blockedPackages", JSONArray(session.blockedPackages.toList()))
            if (!session.label.isNullOrBlank()) {
                put("label", session.label)
            }
        }
    }

    private fun parseActiveSession(raw: String?): ActiveSession? {
        if (raw.isNullOrBlank()) return null
        return try {
            val obj = JSONObject(raw)
            val sessionId = obj.optString("sessionId", "").trim()
            val endTs = obj.optLong("endTimestampMs", 0L)
            if (sessionId.isEmpty() || endTs <= 0L) return null
            val rawPackages = mutableListOf<String>()
            val pkgArr = obj.optJSONArray("blockedPackages")
            if (pkgArr != null) {
                for (i in 0 until pkgArr.length()) {
                    val value = pkgArr.optString(i, "")
                    if (value.isNotBlank()) rawPackages.add(value)
                }
            }
            val blocked = PackageAliasResolver.normalizeBlockedIds(rawPackages, appContext.packageName)
            if (blocked.isEmpty()) return null
            ActiveSession(
                sessionId = sessionId,
                durationMinutes = obj.optInt("durationMinutes", 0),
                endTimestampMs = endTs,
                strictMode = obj.optBoolean("strictMode", false),
                blockedPackages = blocked,
                label = obj.optString("label", "").takeIf { it.isNotBlank() }
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun serializeSchedule(schedule: FocusSchedule): JSONObject {
        return JSONObject().apply {
            put("id", schedule.id)
            put("label", schedule.label)
            put("startHour", schedule.startHour)
            put("startMinute", schedule.startMinute)
            put("endHour", schedule.endHour)
            put("endMinute", schedule.endMinute)
            put("daysOfWeek", JSONArray(schedule.daysOfWeek.toList()))
            put("enabled", schedule.enabled)
            put("strictMode", schedule.strictMode)
            put("blockedPackages", JSONArray(schedule.blockedPackages.toList()))
        }
    }

    private fun parseSchedules(raw: String?): List<FocusSchedule> {
        if (raw.isNullOrBlank()) return emptyList()
        return try {
            val arr = JSONArray(raw)
            val result = mutableListOf<FocusSchedule>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val id = obj.optString("id", "").trim()
                if (id.isEmpty()) continue
                val daysRaw = mutableListOf<Int>()
                val daysArr = obj.optJSONArray("daysOfWeek")
                if (daysArr != null) {
                    for (j in 0 until daysArr.length()) {
                        daysRaw.add(daysArr.optInt(j, -1))
                    }
                }
                val pkgRaw = mutableListOf<String>()
                val pkgArr = obj.optJSONArray("blockedPackages")
                if (pkgArr != null) {
                    for (j in 0 until pkgArr.length()) {
                        val pkg = pkgArr.optString(j, "")
                        if (pkg.isNotBlank()) pkgRaw.add(pkg)
                    }
                }
                val days = ScheduleEvaluator.normalizeDaysOfWeek(daysRaw)
                val pkgs = PackageAliasResolver.normalizeBlockedIds(pkgRaw, appContext.packageName)
                val startHour = obj.optInt("startHour", -1)
                val startMinute = obj.optInt("startMinute", -1)
                val endHour = obj.optInt("endHour", -1)
                val endMinute = obj.optInt("endMinute", -1)
                if (!ScheduleEvaluator.isValidTime(startHour, startMinute) ||
                    !ScheduleEvaluator.isValidTime(endHour, endMinute)
                ) {
                    continue
                }
                result.add(
                    FocusSchedule(
                        id = id,
                        label = obj.optString("label", ""),
                        startHour = startHour,
                        startMinute = startMinute,
                        endHour = endHour,
                        endMinute = endMinute,
                        daysOfWeek = days,
                        enabled = obj.optBoolean("enabled", false),
                        strictMode = obj.optBoolean("strictMode", false),
                        blockedPackages = pkgs
                    )
                )
            }
            result
        } catch (_: Exception) {
            emptyList()
        }
    }

    companion object {
        private const val PREFS_NAME = "atentia_shield_prefs_v1"
        private const val KEY_ACTIVE_SESSION_JSON = "active_session_json"
        private const val KEY_SCHEDULES_JSON = "schedules_json"
        private const val KEY_BLOCKED_ATTEMPT_COUNT = "blocked_attempt_count"
        private const val KEY_LAST_BLOCKED_TS = "last_blocked_timestamp_ms"
        private const val KEY_LAST_BLOCKED_PKG = "last_blocked_package"
        private const val KEY_HAS_REQUESTED_AUTH = "has_requested_auth"

        private val lock = Any()
    }
}
