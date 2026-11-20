package ch.atentia.clinical.shield

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.PowerManager
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import ch.atentia.clinical.MainActivity
import ch.atentia.clinical.R
import ch.atentia.clinical.shield.engine.BlockDecision
import ch.atentia.clinical.shield.engine.BlockingEngine
import ch.atentia.clinical.shield.engine.BlockingStatusSnapshot

class AppMonitorService : Service() {

    private lateinit var store: ShieldStateStore
    private val engine = BlockingEngine()

    private var monitorThread: HandlerThread? = null
    private var monitorHandler: Handler? = null
    private var isDestroyed = false

    private var lastEventTimestampMs: Long = 0L
    private var lastKnownForegroundPackage: String? = null
    private var lastNotificationSignature: String? = null
    private var lastOverlayFallbackNotifMs: Long = 0L
    private var cachedExemptPackages: Set<String> = emptySet()
    private var lastExemptRefreshMs: Long = 0L

    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val action = intent?.action ?: return
            val handler = monitorHandler ?: return
            when (action) {
                Intent.ACTION_SCREEN_OFF -> {
                    handler.removeCallbacks(pollRunnable)
                }
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
                    handler.removeCallbacks(pollRunnable)
                    handler.post(pollRunnable)
                }
            }
        }
    }

    private val pollRunnable = object : Runnable {
        override fun run() {
            if (isDestroyed) return
            val nextDelayMs = evaluateOnce()
            if (nextDelayMs > 0L && !isDestroyed && isDeviceInteractive()) {
                monitorHandler?.postDelayed(this, nextDelayMs)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        store = ShieldStateStore(this)
        ensureNotificationChannel()

        monitorThread = HandlerThread("AtentiaShieldMonitor").apply { start() }
        monitorHandler = Handler(monitorThread!!.looper)

        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_USER_PRESENT)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(screenReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            registerReceiver(screenReceiver, filter)
        }

        promoteToForeground(buildStatusNotification(active = true, blockedCount = 0, label = null))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val nowMs = System.currentTimeMillis()
        val (jsDay, minuteOfDay, secondOfMinute) = store.calendarFields(nowMs)
        val (_, snapshot, monitorableWork) = store.pruneAndComputeStatusAtomic(
            nowMs = nowMs,
            dayOfWeek0To6 = jsDay,
            minuteOfDay = minuteOfDay,
            secondOfMinute = secondOfMinute,
            engine = engine
        )

        if (!monitorableWork) {
            stopServiceCleanly()
            return START_NOT_STICKY
        }

        updateStatusNotificationIfChanged(snapshot)

        monitorHandler?.let { handler ->
            handler.removeCallbacks(pollRunnable)
            if (isDeviceInteractive()) {
                handler.post(pollRunnable)
            }
        }

        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        isDestroyed = true
        lastKnownForegroundPackage = null
        lastEventTimestampMs = 0L
        monitorHandler?.removeCallbacksAndMessages(null)
        try {
            unregisterReceiver(screenReceiver)
        } catch (_: IllegalArgumentException) {
            // Receiver already unregistered
        }
        monitorThread?.quitSafely()
        monitorThread = null
        monitorHandler = null
        super.onDestroy()
    }

    private fun evaluateOnce(): Long {
        val nowMs = System.currentTimeMillis()
        val (jsDay, minuteOfDay, secondOfMinute) = store.calendarFields(nowMs)
        val (_, snapshot, monitorableWork) = store.pruneAndComputeStatusAtomic(
            nowMs = nowMs,
            dayOfWeek0To6 = jsDay,
            minuteOfDay = minuteOfDay,
            secondOfMinute = secondOfMinute,
            engine = engine
        )

        if (!monitorableWork) {
            lastKnownForegroundPackage = null
            lastEventTimestampMs = 0L
            stopServiceCleanly()
            return -1L
        }

        updateStatusNotificationIfChanged(snapshot)

        if (!snapshot.active) {
            lastKnownForegroundPackage = null
            lastEventTimestampMs = 0L
            return STANDBY_POLL_INTERVAL_MS
        }

        if (!isDeviceInteractive()) {
            return -1L
        }

        val foregroundPkg = detectForegroundPackage(nowMs)
        val exempt = getRuntimeExemptPackages(nowMs)
        val canDrawOverlays = Settings.canDrawOverlays(this)

        val (_, decision) = store.evaluateAndPersistForeground(
            nowMs = nowMs,
            dayOfWeek0To6 = jsDay,
            minuteOfDay = minuteOfDay,
            secondOfMinute = secondOfMinute,
            foregroundPackage = foregroundPkg,
            systemExemptPackages = exempt,
            selfPackage = packageName,
            engine = engine,
            recordAttempt = canDrawOverlays
        )

        if (decision is BlockDecision.Block) {
            handleBlockedLaunch(decision, nowMs, canDrawOverlays)
        }

        return ACTIVE_POLL_INTERVAL_MS
    }

    private fun detectForegroundPackage(nowMs: Long): String? {
        val freshCachedPkg = lastKnownForegroundPackage?.takeIf {
            lastEventTimestampMs > 0L && (nowMs - lastEventTimestampMs) <= FOREGROUND_CACHE_TTL_MS
        }
        val usageStatsManager = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return freshCachedPkg

        val lookbackStart = maxOf(lastEventTimestampMs - 1_000L, nowMs - FOREGROUND_CACHE_TTL_MS)
        try {
            val events = usageStatsManager.queryEvents(lookbackStart, nowMs)
            val event = UsageEvents.Event()
            var latestTs = lastEventTimestampMs
            var latestPkg: String? = freshCachedPkg
            var sawForegroundEvent = false

            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                val isForegroundEvent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    event.eventType == UsageEvents.Event.ACTIVITY_RESUMED
                } else {
                    @Suppress("DEPRECATION")
                    event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
                }
                if (isForegroundEvent && !event.packageName.isNullOrBlank() && event.timeStamp >= latestTs) {
                    latestTs = event.timeStamp
                    latestPkg = event.packageName
                    sawForegroundEvent = true
                }
            }

            if (sawForegroundEvent && latestPkg != null) {
                lastEventTimestampMs = latestTs
                lastKnownForegroundPackage = latestPkg
                return latestPkg
            }
            if (freshCachedPkg != null) {
                return freshCachedPkg
            }
        } catch (_: SecurityException) {
            return null
        } catch (_: Exception) {
            // Fall through to usage stats fallback
        }

        return try {
            val stats = usageStatsManager.queryUsageStats(
                UsageStatsManager.INTERVAL_DAILY,
                nowMs - 180_000L,
                nowMs
            )
            val recent = stats
                ?.filter { it.lastTimeUsed > nowMs - 120_000L && !it.packageName.isNullOrBlank() }
                ?.maxByOrNull { it.lastTimeUsed }
            if (recent != null) {
                lastKnownForegroundPackage = recent.packageName
                lastEventTimestampMs = recent.lastTimeUsed
                recent.packageName
            } else {
                freshCachedPkg
            }
        } catch (_: Exception) {
            freshCachedPkg
        }
    }

    private fun handleBlockedLaunch(
        decision: BlockDecision.Block,
        nowMs: Long,
        canDrawOverlays: Boolean
    ) {
        val appLabel = resolveAppLabel(decision.blockedPackage)
        if (canDrawOverlays) {
            val overlayIntent = Intent(this, ShieldOverlayActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS
                )
                putExtra(ShieldOverlayActivity.EXTRA_BLOCKED_PACKAGE, decision.blockedPackage)
                putExtra(ShieldOverlayActivity.EXTRA_BLOCKED_APP_LABEL, appLabel)
                putExtra(ShieldOverlayActivity.EXTRA_REASON_LABEL, decision.reasonLabel)
                putExtra(ShieldOverlayActivity.EXTRA_STRICT_MODE, decision.strictMode)
                putExtra(ShieldOverlayActivity.EXTRA_REMAINING_SECONDS, decision.remainingSeconds)
                decision.endTimestampMs?.let {
                    putExtra(ShieldOverlayActivity.EXTRA_END_TIMESTAMP_MS, it)
                }
            }
            try {
                startActivity(overlayIntent)
            } catch (_: Exception) {
                postOverlayPermissionFallbackNotification(appLabel, nowMs)
            }
        } else {
            postOverlayPermissionFallbackNotification(appLabel, nowMs)
        }
    }

    private fun resolveAppLabel(pkg: String): String {
        return try {
            val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                packageManager.getApplicationInfo(pkg, PackageManager.ApplicationInfoFlags.of(0L))
            } else {
                @Suppress("DEPRECATION")
                packageManager.getApplicationInfo(pkg, 0)
            }
            packageManager.getApplicationLabel(info).toString().trim().ifEmpty { pkg }
        } catch (_: Exception) {
            pkg
        }
    }

    private fun getRuntimeExemptPackages(nowMs: Long): Set<String> {
        if (cachedExemptPackages.isNotEmpty() && (nowMs - lastExemptRefreshMs) < 60_000L) {
            return cachedExemptPackages
        }
        val exempt = linkedSetOf<String>()
        try {
            val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                packageManager.resolveActivity(
                    homeIntent,
                    PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY.toLong())
                )
            } else {
                @Suppress("DEPRECATION")
                packageManager.resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            }
            resolved?.activityInfo?.packageName?.takeIf { it.isNotBlank() }?.let { exempt.add(it) }
        } catch (_: Exception) {
            // Ignore launcher lookup failure
        }

        try {
            val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
            imm?.enabledInputMethodList?.forEach { imi ->
                imi.packageName?.takeIf { it.isNotBlank() }?.let { exempt.add(it) }
            }
        } catch (_: Exception) {
            // Ignore IME lookup failure
        }

        cachedExemptPackages = exempt
        lastExemptRefreshMs = nowMs
        return exempt
    }

    private fun isDeviceInteractive(): Boolean {
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return true
        return pm.isInteractive
    }

    private fun promoteToForeground(notification: Notification) {
        val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        } else {
            0
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgsType)
    }

    private fun updateStatusNotificationIfChanged(snapshot: BlockingStatusSnapshot) {
        val label = snapshot.activeLabel ?: getString(R.string.shield_session_label_default)
        val count = snapshot.activeBlockedPackages.size
        val signature = "${snapshot.active}:$count:$label"
        if (signature == lastNotificationSignature) return
        lastNotificationSignature = signature

        val notification = buildStatusNotification(
            active = snapshot.active,
            blockedCount = count,
            label = label
        )
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        nm?.notify(NOTIFICATION_ID, notification)
    }

    private fun buildStatusNotification(
        active: Boolean,
        blockedCount: Int,
        label: String?
    ): Notification {
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val contentIntent = PendingIntent.getActivity(
            this,
            7100,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val title = if (active) {
            getString(R.string.shield_notif_title_active)
        } else {
            getString(R.string.shield_notif_title_standby)
        }
        val body = if (active) {
            getString(
                R.string.shield_notif_body_active,
                blockedCount,
                label ?: getString(R.string.shield_session_label_default)
            )
        } else {
            getString(R.string.shield_notif_body_standby)
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_atentia_seal)
            .setContentTitle(title)
            .setContentText(body)
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(contentIntent)
            .build()
    }

    private fun postOverlayPermissionFallbackNotification(appLabel: String, nowMs: Long) {
        if (lastOverlayFallbackNotifMs > 0L &&
            (nowMs - lastOverlayFallbackNotifMs) in 0 until OVERLAY_FALLBACK_THROTTLE_MS
        ) {
            return
        }
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        lastOverlayFallbackNotifMs = nowMs
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val contentIntent = PendingIntent.getActivity(
            this,
            7103,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_atentia_seal)
            .setContentTitle(getString(R.string.shield_notif_overlay_missing_title))
            .setContentText(getString(R.string.shield_notif_overlay_missing_body, appLabel))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(contentIntent)
            .build()
        nm.notify(OVERLAY_ALERT_NOTIFICATION_ID, notification)
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    getString(R.string.shield_notif_channel_name),
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = getString(R.string.shield_notif_channel_desc)
                    setShowBadge(false)
                }
                nm.createNotificationChannel(channel)
            }
        }
    }

    private fun stopServiceCleanly() {
        lastKnownForegroundPackage = null
        lastEventTimestampMs = 0L
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    companion object {
        const val CHANNEL_ID = "atentia_focus_shield"
        private const val NOTIFICATION_ID = 7101
        private const val OVERLAY_ALERT_NOTIFICATION_ID = 7102
        private const val ACTIVE_POLL_INTERVAL_MS = 750L
        private const val STANDBY_POLL_INTERVAL_MS = 15_000L
        private const val FOREGROUND_CACHE_TTL_MS = 60_000L
        private const val OVERLAY_FALLBACK_THROTTLE_MS = 30_000L
    }
}
