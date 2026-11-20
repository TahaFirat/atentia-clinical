package ch.atentia.clinical

import android.Manifest
import android.app.AlertDialog
import android.app.AppOpsManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import androidx.activity.result.ActivityResult
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import ch.atentia.clinical.shield.AppMonitorService
import ch.atentia.clinical.shield.ScheduleAlarmHelper
import ch.atentia.clinical.shield.ShieldStateStore
import ch.atentia.clinical.shield.engine.ActiveSession
import ch.atentia.clinical.shield.engine.BlockingEngine
import ch.atentia.clinical.shield.engine.FocusSchedule
import ch.atentia.clinical.shield.engine.InstalledAppEntry
import ch.atentia.clinical.shield.engine.PackageAliasResolver
import ch.atentia.clinical.shield.engine.ScheduleEvaluator
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import org.json.JSONObject

@CapacitorPlugin(
    name = "AtentiaShield",
    permissions = [
        Permission(
            strings = [Manifest.permission.POST_NOTIFICATIONS],
            alias = AtentiaShieldPlugin.NOTIFICATIONS_ALIAS
        )
    ]
)
class AtentiaShieldPlugin : Plugin() {

    private val engine = BlockingEngine()

    private val store: ShieldStateStore by lazy {
        ShieldStateStore(context)
    }

    @PluginMethod
    fun getCapabilities(call: PluginCall) {
        call.resolve(buildCapabilitiesPayload())
    }

    @PluginMethod
    fun requestAuthorization(call: PluginCall) {
        store.setHasRequestedAuth(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState(NOTIFICATIONS_ALIAS) != PermissionState.GRANTED
        ) {
            requestPermissionForAlias(NOTIFICATIONS_ALIAS, call, "onNotificationsPermissionCallback")
            return
        }
        continueAuthorizationWithSpecialSettings(call)
    }

    @PermissionCallback
    private fun onNotificationsPermissionCallback(call: PluginCall) {
        continueAuthorizationWithSpecialSettings(call)
    }

    private fun continueAuthorizationWithSpecialSettings(call: PluginCall) {
        val usageGranted = hasUsageStatsPermission(context)
        val overlayGranted = hasOverlayPermission(context)

        val missingPermission = when {
            !usageGranted -> "usage_stats"
            !overlayGranted -> "overlay"
            else -> null
        }

        if (missingPermission == null) {
            call.resolve(
                JSObject().apply {
                    put("granted", true)
                    put("status", "approved")
                    put("detailMessage", "Android Focus Shield permissions granted.")
                }
            )
            return
        }

        val intent = buildPermissionIntent(missingPermission)
        try {
            startActivityForResult(call, intent, "onAuthorizationSettingsResult")
        } catch (_: ActivityNotFoundException) {
            try {
                startActivityForResult(
                    call,
                    buildPermissionIntent("app_settings"),
                    "onAuthorizationSettingsResult"
                )
            } catch (_: Exception) {
                resolveAuthorizationSnapshot(call)
            }
        } catch (_: Exception) {
            resolveAuthorizationSnapshot(call)
        }
    }

    @ActivityCallback
    private fun onAuthorizationSettingsResult(call: PluginCall?, result: ActivityResult?) {
        if (call == null) return
        resolveAuthorizationSnapshot(call)
    }

    private fun resolveAuthorizationSnapshot(call: PluginCall) {
        val usageGranted = hasUsageStatsPermission(context)
        val overlayGranted = hasOverlayPermission(context)
        val notificationsGranted = areNotificationsGranted(context)
        val granted = usageGranted && overlayGranted
        val status = engine.resolveAuthorizationStatus(
            usageStatsGranted = usageGranted,
            overlayGranted = overlayGranted,
            hasRequestedAuth = store.getHasRequestedAuth()
        )
        call.resolve(
            JSObject().apply {
                put("granted", granted)
                put("status", status)
                put(
                    "detailMessage",
                    buildDetailMessage(usageGranted, overlayGranted, notificationsGranted)
                )
            }
        )
    }

    @PluginMethod
    fun openPermissionSettings(call: PluginCall) {
        val permission = call.getString("permission") ?: "app_settings"
        val opened = launchPermissionSettings(permission)
        call.resolve(JSObject().apply { put("opened", opened) })
    }

    @PluginMethod
    fun getInstalledApps(call: PluginCall) {
        val apps = queryInstalledLaunchableApps()
        val jsArray = JSArray()
        for (app in apps) {
            jsArray.put(
                JSObject().apply {
                    put("id", app.id)
                    put("label", app.label)
                    put("isRecommendedDistractor", app.isRecommendedDistractor)
                }
            )
        }
        call.resolve(JSObject().apply { put("apps", jsArray) })
    }

    @PluginMethod
    fun presentAppPicker(call: PluginCall) {
        val hostActivity = activity
        if (hostActivity == null || hostActivity.isFinishing || hostActivity.isDestroyed) {
            call.resolve(
                JSObject().apply {
                    put("cancelled", true)
                    put("selectionCount", 0)
                    put("selectedApps", JSArray())
                }
            )
            return
        }

        val installed = queryInstalledLaunchableApps()
        val rawSelected = extractStringList(call.getArray("selectedIds"))
        val preselected = PackageAliasResolver.normalizeBlockedIds(rawSelected, context.packageName)

        val labels = installed.map { it.label }.toTypedArray()
        val checked = BooleanArray(installed.size) { index ->
            installed[index].id in preselected
        }

        hostActivity.runOnUiThread {
            if (hostActivity.isFinishing || hostActivity.isDestroyed) {
                call.resolve(
                    JSObject().apply {
                        put("cancelled", true)
                        put("selectionCount", 0)
                        put("selectedApps", JSArray())
                    }
                )
                return@runOnUiThread
            }

            var resolved = false
            fun resolveCancelled() {
                if (resolved) return
                resolved = true
                call.resolve(
                    JSObject().apply {
                        put("cancelled", true)
                        put("selectionCount", 0)
                        put("selectedApps", JSArray())
                    }
                )
            }

            AlertDialog.Builder(hostActivity)
                .setTitle(context.getString(R.string.shield_picker_title))
                .setMultiChoiceItems(labels, checked) { _, which, isChecked ->
                    if (which in checked.indices) {
                        checked[which] = isChecked
                    }
                }
                .setPositiveButton(context.getString(R.string.shield_picker_confirm)) { _, _ ->
                    if (resolved) return@setPositiveButton
                    resolved = true
                    val selectedArray = JSArray()
                    var count = 0
                    for (i in installed.indices) {
                        if (checked[i]) {
                            val entry = installed[i]
                            selectedArray.put(
                                JSObject().apply {
                                    put("id", entry.id)
                                    put("label", entry.label)
                                    put(
                                        "category",
                                        if (entry.isRecommendedDistractor) "distractor" else "app"
                                    )
                                }
                            )
                            count++
                        }
                    }
                    call.resolve(
                        JSObject().apply {
                            put("cancelled", false)
                            put("selectionCount", count)
                            put("selectedApps", selectedArray)
                        }
                    )
                }
                .setNegativeButton(context.getString(R.string.shield_picker_cancel)) { _, _ ->
                    resolveCancelled()
                }
                .setOnCancelListener {
                    resolveCancelled()
                }
                .show()
        }
    }

    @PluginMethod
    fun startBlockingSession(call: PluginCall) {
        val sessionId = call.getString("sessionId")?.trim().orEmpty()
        if (sessionId.isEmpty()) {
            call.reject("sessionId is required")
            return
        }

        val nowMs = System.currentTimeMillis()
        val durationMinutes = call.getNumberInt("durationMinutes", 0)
        val rawEndTs = call.getNumberLong("endTimestampMs")
        val endTimestampMs = when {
            rawEndTs != null && rawEndTs > nowMs -> rawEndTs
            durationMinutes > 0 -> nowMs + durationMinutes.toLong() * 60_000L
            else -> 0L
        }

        if (endTimestampMs <= nowMs) {
            call.reject("endTimestampMs or positive durationMinutes is required")
            return
        }

        val strictMode = call.getBoolean("strictMode", false) ?: false
        val label = call.getString("label")?.trim()?.takeIf { it.isNotEmpty() }
        val rawBlockedIds = extractStringList(call.getArray("blockedAppIds"))
        val blockedPackages = PackageAliasResolver.normalizeBlockedIds(
            rawIds = rawBlockedIds,
            selfPackage = context.packageName
        )

        if (blockedPackages.isEmpty()) {
            call.resolve(
                JSObject().apply {
                    put("active", false)
                    put("osEnforced", false)
                    put("reason", "no_blocked_apps")
                }
            )
            return
        }

        if (!hasUsageStatsPermission(context)) {
            call.resolve(
                JSObject().apply {
                    put("active", false)
                    put("osEnforced", false)
                    put("reason", "usage_stats_required")
                }
            )
            return
        }

        if (!hasOverlayPermission(context)) {
            call.resolve(
                JSObject().apply {
                    put("active", false)
                    put("osEnforced", false)
                    put("reason", "overlay_permission_required")
                }
            )
            return
        }

        val session = ActiveSession(
            sessionId = sessionId,
            durationMinutes = durationMinutes.coerceAtLeast(1),
            endTimestampMs = endTimestampMs,
            strictMode = strictMode,
            blockedPackages = blockedPackages,
            label = label
        )
        store.saveActiveSession(session, resetAttemptStats = true)
        ScheduleAlarmHelper.scheduleSessionEndAlarm(context, endTimestampMs)
        startMonitorServiceSafely()

        call.resolve(
            JSObject().apply {
                put("active", true)
                put("osEnforced", true)
            }
        )
    }

    @PluginMethod
    fun stopBlockingSession(call: PluginCall) {
        val requestedSessionId = call.getString("sessionId")?.trim()
        val nowMs = System.currentTimeMillis()
        val (jsDay, minuteOfDay, secondOfMinute) = store.calendarFields(nowMs)
        val (pruned, snapshot, monitorableWork) = store.stopSessionAtomic(
            sessionId = requestedSessionId,
            nowMs = nowMs,
            dayOfWeek0To6 = jsDay,
            minuteOfDay = minuteOfDay,
            secondOfMinute = secondOfMinute,
            engine = engine
        )

        if (pruned.activeSession == null) {
            ScheduleAlarmHelper.cancelSessionEndAlarm(context)
        }

        if (monitorableWork &&
            hasUsageStatsPermission(context) &&
            hasOverlayPermission(context)
        ) {
            startMonitorServiceSafely()
        } else {
            context.stopService(Intent(context, AppMonitorService::class.java))
        }

        call.resolve(
            JSObject().apply {
                put("active", snapshot.active)
                put("blockedAttemptCount", snapshot.blockedAttemptCount)
            }
        )
    }

    @PluginMethod
    fun syncSchedules(call: PluginCall) {
        val rawArray = call.getArray("schedules")
        val parsed = mutableListOf<FocusSchedule>()

        if (rawArray != null) {
            for (i in 0 until rawArray.length()) {
                val obj = rawArray.optJSONObject(i) ?: continue
                val schedule = parseScheduleObject(obj) ?: continue
                parsed.add(schedule)
            }
        }

        val nowMs = System.currentTimeMillis()
        store.saveSchedules(parsed)
        ScheduleAlarmHelper.scheduleNextBoundaryAlarm(context, parsed, nowMs)

        val state = store.pruneExpiredSessionAtomic(nowMs, engine)

        if (engine.hasMonitorableWork(state, nowMs) &&
            hasUsageStatsPermission(context) &&
            hasOverlayPermission(context)
        ) {
            startMonitorServiceSafely()
        } else if (!engine.hasMonitorableWork(state, nowMs)) {
            context.stopService(Intent(context, AppMonitorService::class.java))
        }

        val osScheduledCount = parsed.count {
            it.enabled && it.blockedPackages.isNotEmpty() && it.daysOfWeek.isNotEmpty()
        }

        call.resolve(
            JSObject().apply {
                put("synced", true)
                put("osScheduledCount", osScheduledCount)
            }
        )
    }

    @PluginMethod
    fun getBlockingStatus(call: PluginCall) {
        val nowMs = System.currentTimeMillis()
        val (jsDay, minuteOfDay, secondOfMinute) = store.calendarFields(nowMs)
        val (_, snapshot, _) = store.pruneAndComputeStatusAtomic(
            nowMs = nowMs,
            dayOfWeek0To6 = jsDay,
            minuteOfDay = minuteOfDay,
            secondOfMinute = secondOfMinute,
            engine = engine
        )
        val permissionsGranted = hasUsageStatsPermission(context) && hasOverlayPermission(context)
        val osEnforced = snapshot.active && permissionsGranted

        val result = JSObject().apply {
            put("active", snapshot.active)
            put("osEnforced", osEnforced)
            put("blockedAttemptCount", snapshot.blockedAttemptCount)
            if (snapshot.active && !snapshot.activeSessionId.isNullOrBlank()) {
                put("activeSessionId", snapshot.activeSessionId)
            }
            if (snapshot.active) {
                put("remainingSeconds", snapshot.remainingSeconds)
            }
            snapshot.lastBlockedTimestampMs?.takeIf { it > 0L }?.let {
                put("lastBlockedTimestampMs", it)
            }
        }
        call.resolve(result)
    }

    private fun buildCapabilitiesPayload(): JSObject {
        val usageGranted = hasUsageStatsPermission(context)
        val overlayGranted = hasOverlayPermission(context)
        val accessibilityEnabled = isAccessibilityServiceEnabled(context)
        val notificationsGranted = areNotificationsGranted(context)
        val authorizationStatus = engine.resolveAuthorizationStatus(
            usageStatsGranted = usageGranted,
            overlayGranted = overlayGranted,
            hasRequestedAuth = store.getHasRequestedAuth()
        )
        val detailMessage = buildDetailMessage(
            usageGranted = usageGranted,
            overlayGranted = overlayGranted,
            notificationsGranted = notificationsGranted
        )

        return JSObject().apply {
            put("platform", "android")
            put("familyControlsSupported", false)
            put("familyControlsEntitlementStatus", "unsupported")
            put("authorizationStatus", authorizationStatus)
            put("usageStatsGranted", usageGranted)
            put("overlayGranted", overlayGranted)
            put("accessibilityEnabled", accessibilityEnabled)
            put("notificationsGranted", notificationsGranted)
            put("detailMessage", detailMessage)
        }
    }

    private fun buildDetailMessage(
        usageGranted: Boolean,
        overlayGranted: Boolean,
        notificationsGranted: Boolean
    ): String {
        val missing = mutableListOf<String>()
        if (!usageGranted) missing.add("Usage Access")
        if (!overlayGranted) missing.add("Display over other apps")
        if (!notificationsGranted) missing.add("Notifications")
        return if (missing.isEmpty()) {
            "Android Focus Shield permissions granted."
        } else {
            "Pending Android permissions: ${missing.joinToString(", ")}."
        }
    }

    private fun queryInstalledLaunchableApps(): List<InstalledAppEntry> {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.queryIntentActivities(
                intent,
                PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_ALL.toLong())
            )
        } else {
            @Suppress("DEPRECATION")
            pm.queryIntentActivities(intent, PackageManager.MATCH_ALL)
        }

        val seen = linkedMapOf<String, InstalledAppEntry>()
        for (info in resolved) {
            val pkg = info.activityInfo?.packageName?.trim() ?: continue
            if (PackageAliasResolver.isNeverBlocked(pkg, context.packageName)) continue
            if (seen.containsKey(pkg)) continue
            val label = info.loadLabel(pm)?.toString()?.trim().orEmpty().ifEmpty { pkg }
            seen[pkg] = InstalledAppEntry(
                id = pkg,
                label = label,
                isRecommendedDistractor = PackageAliasResolver.isRecommendedDistractor(pkg)
            )
        }
        return PackageAliasResolver.sortInstalledApps(seen.values.toList())
    }

    private fun parseScheduleObject(obj: JSONObject): FocusSchedule? {
        val id = obj.optString("id", "").trim()
        if (id.isEmpty()) return null
        val label = obj.optString("label", "").trim()
        val startHour = (obj.opt("startHour") as? Number)?.toInt() ?: return null
        val startMinute = (obj.opt("startMinute") as? Number)?.toInt() ?: return null
        val endHour = (obj.opt("endHour") as? Number)?.toInt() ?: return null
        val endMinute = (obj.opt("endMinute") as? Number)?.toInt() ?: return null
        if (!ScheduleEvaluator.isValidTime(startHour, startMinute) ||
            !ScheduleEvaluator.isValidTime(endHour, endMinute)
        ) {
            return null
        }

        val daysRaw = mutableListOf<Int>()
        val daysArr = obj.optJSONArray("daysOfWeek")
        if (daysArr != null) {
            for (i in 0 until daysArr.length()) {
                val dayNum = (daysArr.opt(i) as? Number)?.toInt()
                if (dayNum != null) daysRaw.add(dayNum)
            }
        }
        val daysOfWeek = ScheduleEvaluator.normalizeDaysOfWeek(daysRaw)

        val blockedRaw = mutableListOf<String>()
        val blockedArr = obj.optJSONArray("blockedAppIds")
        if (blockedArr != null) {
            for (i in 0 until blockedArr.length()) {
                val item = blockedArr.optString(i, "")
                if (item.isNotBlank()) blockedRaw.add(item)
            }
        }
        val blockedPackages = PackageAliasResolver.normalizeBlockedIds(blockedRaw, context.packageName)

        return FocusSchedule(
            id = id,
            label = label,
            startHour = startHour,
            startMinute = startMinute,
            endHour = endHour,
            endMinute = endMinute,
            daysOfWeek = daysOfWeek,
            enabled = obj.optBoolean("enabled", false),
            strictMode = obj.optBoolean("strictMode", false),
            blockedPackages = blockedPackages
        )
    }

    private fun extractStringList(array: JSArray?): List<String> {
        if (array == null) return emptyList()
        val result = mutableListOf<String>()
        for (i in 0 until array.length()) {
            val item = array.optString(i, "").trim()
            if (item.isNotEmpty()) result.add(item)
        }
        return result
    }

    private fun startMonitorServiceSafely() {
        try {
            ContextCompat.startForegroundService(
                context,
                Intent(context, AppMonitorService::class.java)
            )
        } catch (_: Exception) {
            // Best-effort service start
        }
    }

    private fun launchPermissionSettings(permission: String): Boolean {
        val candidates = mutableListOf(buildPermissionIntent(permission))
        if (permission == "usage_stats") {
            candidates.add(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
        } else if (permission == "overlay") {
            candidates.add(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION))
        }
        candidates.add(buildPermissionIntent("app_settings"))

        val hostActivity = activity
        for (intent in candidates) {
            try {
                if (hostActivity != null) {
                    hostActivity.startActivity(intent)
                } else {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(intent)
                }
                return true
            } catch (_: ActivityNotFoundException) {
                continue
            } catch (_: Exception) {
                continue
            }
        }
        return false
    }

    private fun buildPermissionIntent(permission: String): Intent {
        val pkgUri = Uri.fromParts("package", context.packageName, null)
        val pm = context.packageManager

        return when (permission) {
            "usage_stats" -> {
                val withPkg = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, pkgUri)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                    withPkg.resolveActivity(pm) != null
                ) {
                    withPkg
                } else {
                    Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
                }
            }
            "overlay" -> {
                val withPkg = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkgUri)
                if (withPkg.resolveActivity(pm) != null) {
                    withPkg
                } else {
                    Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION)
                }
            }
            "accessibility" -> Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
            "notifications" -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                } else {
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri)
                }
            }
            else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri)
        }
    }

    private fun hasUsageStatsPermission(ctx: Context): Boolean {
        val appOps = ctx.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            @Suppress("DEPRECATION")
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                ctx.packageName
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                ctx.packageName
            )
        }
        if (mode == AppOpsManager.MODE_ALLOWED) return true
        if (mode == AppOpsManager.MODE_DEFAULT) {
            return ctx.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS) ==
                PackageManager.PERMISSION_GRANTED
        }
        return false
    }

    private fun hasOverlayPermission(ctx: Context): Boolean {
        return Settings.canDrawOverlays(ctx)
    }

    private fun isAccessibilityServiceEnabled(ctx: Context): Boolean {
        val enabledServices = Settings.Secure.getString(
            ctx.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        return enabledServices.split(':').any { it.startsWith("${ctx.packageName}/") }
    }

    private fun areNotificationsGranted(ctx: Context): Boolean {
        val enabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled()
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            enabled && ContextCompat.checkSelfPermission(
                ctx,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            enabled
        }
    }

    private fun PluginCall.getNumberLong(key: String): Long? =
        (this.data?.opt(key) as? Number)?.toLong()

    private fun PluginCall.getNumberInt(key: String, defaultValue: Int = 0): Int =
        (this.data?.opt(key) as? Number)?.toInt() ?: defaultValue

    companion object {
        const val NOTIFICATIONS_ALIAS = "notifications"
    }
}
