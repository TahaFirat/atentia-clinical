package ch.atentia.clinical.shield.engine

class BlockingEngine(
    private val debounceMs: Long = DEFAULT_DEBOUNCE_MS
) {
    fun pruneExpiredSession(state: ShieldPersistedState, nowMs: Long): ShieldPersistedState {
        val session = state.activeSession ?: return state
        return if (session.endTimestampMs <= nowMs) {
            state.copy(activeSession = null)
        } else {
            state
        }
    }

    fun computeStatus(
        state: ShieldPersistedState,
        nowMs: Long,
        dayOfWeek0To6: Int,
        minuteOfDay: Int,
        secondOfMinute: Int
    ): BlockingStatusSnapshot {
        val activeSession = state.activeSession?.takeIf {
            it.endTimestampMs > nowMs && it.blockedPackages.isNotEmpty()
        }
        val activeSchedules = ScheduleEvaluator.findActiveSchedules(
            schedules = state.schedules,
            dayOfWeek0To6 = dayOfWeek0To6,
            minuteOfDay = minuteOfDay
        )

        if (activeSession == null && activeSchedules.isEmpty()) {
            return BlockingStatusSnapshot(
                active = false,
                activeSessionId = null,
                remainingSeconds = 0L,
                blockedAttemptCount = state.blockedAttemptCount,
                lastBlockedTimestampMs = state.lastBlockedTimestampMs
            )
        }

        val mergedPackages = linkedSetOf<String>()
        var strict = false
        if (activeSession != null) {
            mergedPackages.addAll(activeSession.blockedPackages)
            if (activeSession.strictMode) strict = true
        }

        var maxScheduleRemaining = 0L
        for (schedule in activeSchedules) {
            mergedPackages.addAll(schedule.blockedPackages)
            if (schedule.strictMode) strict = true
            val rem = ScheduleEvaluator.remainingSecondsForSchedule(
                schedule = schedule,
                minuteOfDay = minuteOfDay,
                secondOfMinute = secondOfMinute
            )
            if (rem > maxScheduleRemaining) maxScheduleRemaining = rem
        }

        if (activeSession != null) {
            val sessionRemaining = ((activeSession.endTimestampMs - nowMs) / 1000L).coerceAtLeast(0L)
            val activeLabel = activeSession.label?.takeIf { it.isNotBlank() }
                ?: activeSchedules.firstOrNull { it.label.isNotBlank() }?.label
            return BlockingStatusSnapshot(
                active = true,
                activeSessionId = activeSession.sessionId,
                remainingSeconds = sessionRemaining,
                blockedAttemptCount = state.blockedAttemptCount,
                lastBlockedTimestampMs = state.lastBlockedTimestampMs,
                activeBlockedPackages = mergedPackages,
                strictMode = strict,
                activeLabel = activeLabel,
                activeEndTimestampMs = activeSession.endTimestampMs
            )
        }

        val primary = activeSchedules.first()
        return BlockingStatusSnapshot(
            active = true,
            activeSessionId = "schedule:${primary.id}",
            remainingSeconds = maxScheduleRemaining,
            blockedAttemptCount = state.blockedAttemptCount,
            lastBlockedTimestampMs = state.lastBlockedTimestampMs,
            activeBlockedPackages = mergedPackages,
            strictMode = strict,
            activeLabel = primary.label.takeIf { it.isNotBlank() },
            activeEndTimestampMs = nowMs + maxScheduleRemaining * 1000L
        )
    }

    fun evaluateForeground(
        state: ShieldPersistedState,
        foregroundPackage: String?,
        nowMs: Long,
        dayOfWeek0To6: Int,
        minuteOfDay: Int,
        secondOfMinute: Int,
        systemExemptPackages: Set<String> = emptySet(),
        selfPackage: String = PackageAliasResolver.ATENTIA_PACKAGE
    ): Pair<ShieldPersistedState, BlockDecision> {
        val pruned = pruneExpiredSession(state, nowMs)
        val pkg = foregroundPackage?.trim()
        if (pkg.isNullOrEmpty() ||
            PackageAliasResolver.isNeverBlocked(pkg, selfPackage) ||
            pkg in systemExemptPackages
        ) {
            return pruned to BlockDecision.Allow
        }

        val snapshot = computeStatus(
            state = pruned,
            nowMs = nowMs,
            dayOfWeek0To6 = dayOfWeek0To6,
            minuteOfDay = minuteOfDay,
            secondOfMinute = secondOfMinute
        )

        if (!snapshot.active || pkg !in snapshot.activeBlockedPackages) {
            return pruned to BlockDecision.Allow
        }

        val lastBlockedMs = pruned.lastBlockedTimestampMs
        if (pruned.lastBlockedPackage == pkg &&
            lastBlockedMs != null &&
            (nowMs - lastBlockedMs) in 0 until debounceMs
        ) {
            return pruned to BlockDecision.Debounced
        }

        val activeSession = pruned.activeSession?.takeIf {
            it.endTimestampMs > nowMs && it.blockedPackages.isNotEmpty()
        }
        val activeSchedules = ScheduleEvaluator.findActiveSchedules(
            schedules = pruned.schedules,
            dayOfWeek0To6 = dayOfWeek0To6,
            minuteOfDay = minuteOfDay
        )
        val matchingSchedules = activeSchedules.filter { pkg in it.blockedPackages }

        val reasonLabel: String
        val remainingSeconds: Long
        val activeSessionId: String?
        val endTimestampMs: Long?

        if (activeSession != null && pkg in activeSession.blockedPackages) {
            reasonLabel = activeSession.label?.takeIf { it.isNotBlank() }
                ?: matchingSchedules.firstOrNull { it.label.isNotBlank() }?.label
                ?: DEFAULT_REASON_LABEL
            remainingSeconds = ((activeSession.endTimestampMs - nowMs) / 1000L).coerceAtLeast(0L)
            activeSessionId = activeSession.sessionId
            endTimestampMs = activeSession.endTimestampMs
        } else if (matchingSchedules.isNotEmpty()) {
            val primaryMatch = matchingSchedules.first()
            val maxScheduleRem = matchingSchedules.maxOf {
                ScheduleEvaluator.remainingSecondsForSchedule(it, minuteOfDay, secondOfMinute)
            }
            reasonLabel = primaryMatch.label.takeIf { it.isNotBlank() }
                ?: matchingSchedules.firstOrNull { it.label.isNotBlank() }?.label
                ?: DEFAULT_REASON_LABEL
            remainingSeconds = maxScheduleRem
            activeSessionId = if (activeSession != null) activeSession.sessionId else "schedule:${primaryMatch.id}"
            endTimestampMs = nowMs + maxScheduleRem * 1000L
        } else {
            reasonLabel = snapshot.activeLabel ?: DEFAULT_REASON_LABEL
            remainingSeconds = snapshot.remainingSeconds
            activeSessionId = snapshot.activeSessionId
            endTimestampMs = snapshot.activeEndTimestampMs
        }

        val updated = pruned.copy(
            blockedAttemptCount = pruned.blockedAttemptCount + 1,
            lastBlockedTimestampMs = nowMs,
            lastBlockedPackage = pkg
        )
        val decision = BlockDecision.Block(
            blockedPackage = pkg,
            reasonLabel = reasonLabel,
            strictMode = snapshot.strictMode,
            remainingSeconds = remainingSeconds,
            activeSessionId = activeSessionId,
            endTimestampMs = endTimestampMs
        )
        return updated to decision
    }

    fun hasMonitorableWork(state: ShieldPersistedState, nowMs: Long): Boolean {
        val pruned = pruneExpiredSession(state, nowMs)
        if (pruned.activeSession != null && pruned.activeSession.blockedPackages.isNotEmpty()) {
            return true
        }
        return pruned.schedules.any {
            it.enabled &&
                it.blockedPackages.isNotEmpty() &&
                ScheduleEvaluator.normalizeDaysOfWeek(it.daysOfWeek).isNotEmpty() &&
                ScheduleEvaluator.isValidTime(it.startHour, it.startMinute) &&
                ScheduleEvaluator.isValidTime(it.endHour, it.endMinute)
        }
    }

    fun resolveAuthorizationStatus(
        usageStatsGranted: Boolean,
        overlayGranted: Boolean,
        hasRequestedAuth: Boolean
    ): String {
        return when {
            usageStatsGranted && overlayGranted -> "approved"
            !hasRequestedAuth -> "not_determined"
            else -> "denied"
        }
    }

    companion object {
        const val DEFAULT_DEBOUNCE_MS = 1500L
        const val DEFAULT_REASON_LABEL = "Clinical Focus Protocol"
    }
}
