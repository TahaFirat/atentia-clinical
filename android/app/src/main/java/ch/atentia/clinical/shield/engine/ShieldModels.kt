package ch.atentia.clinical.shield.engine

data class ActiveSession(
    val sessionId: String,
    val durationMinutes: Int,
    val endTimestampMs: Long,
    val strictMode: Boolean,
    val blockedPackages: Set<String>,
    val label: String? = null
)

data class FocusSchedule(
    val id: String,
    val label: String,
    val startHour: Int,
    val startMinute: Int,
    val endHour: Int,
    val endMinute: Int,
    val daysOfWeek: Set<Int>,
    val enabled: Boolean,
    val strictMode: Boolean,
    val blockedPackages: Set<String>
)

data class ShieldPersistedState(
    val activeSession: ActiveSession? = null,
    val schedules: List<FocusSchedule> = emptyList(),
    val blockedAttemptCount: Int = 0,
    val lastBlockedTimestampMs: Long? = null,
    val lastBlockedPackage: String? = null
)

sealed class BlockDecision {
    data object Allow : BlockDecision()
    data object Debounced : BlockDecision()
    data class Block(
        val blockedPackage: String,
        val reasonLabel: String,
        val strictMode: Boolean,
        val remainingSeconds: Long,
        val activeSessionId: String?,
        val endTimestampMs: Long?
    ) : BlockDecision()
}

data class BlockingStatusSnapshot(
    val active: Boolean,
    val activeSessionId: String? = null,
    val remainingSeconds: Long = 0L,
    val blockedAttemptCount: Int = 0,
    val lastBlockedTimestampMs: Long? = null,
    val activeBlockedPackages: Set<String> = emptySet(),
    val strictMode: Boolean = false,
    val activeLabel: String? = null,
    val activeEndTimestampMs: Long? = null
)
