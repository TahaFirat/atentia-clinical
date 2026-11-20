package ch.atentia.clinical.shield

import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import ch.atentia.clinical.MainActivity
import ch.atentia.clinical.R
import ch.atentia.clinical.shield.engine.BlockingEngine
import java.util.Locale

class ShieldOverlayActivity : AppCompatActivity() {

    private lateinit var store: ShieldStateStore
    private val engine = BlockingEngine()
    private val mainHandler = Handler(Looper.getMainLooper())

    private var endTimestampMs: Long = 0L
    private var fallbackRemainingSeconds: Long = 0L

    private lateinit var tvStatusPill: TextView
    private lateinit var statusDot: View
    private lateinit var statusPillContainer: LinearLayout
    private lateinit var tvHeadline: TextView
    private lateinit var tvSessionLabel: TextView
    private lateinit var tvCountdown: TextView
    private lateinit var tvStrictNote: TextView

    private val countdownRunnable = object : Runnable {
        override fun run() {
            updateCountdownDisplay()
            mainHandler.postDelayed(this, 1000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_shield_overlay)
        store = ShieldStateStore(this)

        configureSystemBars()
        bindViews()
        applyClinicalSurfaces()
        applyIntentData(intent)

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    navigateHomeAndFinish()
                }
            }
        )
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        applyIntentData(intent)
    }

    override fun onResume() {
        super.onResume()
        mainHandler.removeCallbacks(countdownRunnable)
        mainHandler.post(countdownRunnable)
    }

    override fun onPause() {
        mainHandler.removeCallbacks(countdownRunnable)
        super.onPause()
    }

    private fun configureSystemBars() {
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.parseColor("#0B1220")
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.parseColor("#0B1220")
        WindowCompat.setDecorFitsSystemWindows(window, true)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
    }

    private fun bindViews() {
        tvStatusPill = findViewById(R.id.tvStatusPill)
        statusDot = findViewById(R.id.statusDot)
        statusPillContainer = findViewById(R.id.statusPillContainer)
        tvHeadline = findViewById(R.id.tvHeadline)
        tvSessionLabel = findViewById(R.id.tvSessionLabel)
        tvCountdown = findViewById(R.id.tvCountdown)
        tvStrictNote = findViewById(R.id.tvStrictNote)

        findViewById<Button>(R.id.btnReturnToAtentia).setOnClickListener {
            returnToAtentiaAndFinish()
        }
        findViewById<Button>(R.id.btnGoHome).setOnClickListener {
            navigateHomeAndFinish()
        }
    }

    private fun applyClinicalSurfaces() {
        val density = resources.displayMetrics.density

        findViewById<LinearLayout>(R.id.shieldCardContainer).background = GradientDrawable().apply {
            setColor(Color.parseColor("#131D31"))
            cornerRadius = 20f * density
            setStroke((1f * density).toInt().coerceAtLeast(1), Color.parseColor("#243453"))
        }

        statusPillContainer.background = GradientDrawable().apply {
            setColor(Color.parseColor("#0F2928"))
            cornerRadius = 999f * density
            setStroke((1f * density).toInt().coerceAtLeast(1), Color.parseColor("#0D9488"))
        }

        statusDot.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor("#34D399"))
        }

        findViewById<FrameLayout>(R.id.sealBadgeContainer).background = GradientDrawable().apply {
            setColor(Color.parseColor("#1E293B"))
            cornerRadius = 16f * density
            setStroke((1f * density).toInt().coerceAtLeast(1), Color.parseColor("#334155"))
        }

        findViewById<LinearLayout>(R.id.timerBoxContainer).background = GradientDrawable().apply {
            setColor(Color.parseColor("#0B1220"))
            cornerRadius = 14f * density
            setStroke((1f * density).toInt().coerceAtLeast(1), Color.parseColor("#1E293B"))
        }

        findViewById<Button>(R.id.btnReturnToAtentia).background = GradientDrawable().apply {
            setColor(Color.parseColor("#2563EB"))
            cornerRadius = 14f * density
        }

        findViewById<Button>(R.id.btnGoHome).background = GradientDrawable().apply {
            setColor(Color.parseColor("#1E293B"))
            cornerRadius = 14f * density
            setStroke((1f * density).toInt().coerceAtLeast(1), Color.parseColor("#334155"))
        }
    }

    private fun applyIntentData(intent: Intent?) {
        val blockedPkg = intent?.getStringExtra(EXTRA_BLOCKED_PACKAGE)
        val extraLabel = intent?.getStringExtra(EXTRA_BLOCKED_APP_LABEL)
        val appName = extraLabel?.takeIf { it.isNotBlank() }
            ?: blockedPkg?.let { resolveAppLabel(it) }
            ?: getString(R.string.shield_app_fallback)

        val reasonLabel = intent?.getStringExtra(EXTRA_REASON_LABEL)
            ?.takeIf { it.isNotBlank() }
            ?: getString(R.string.shield_session_label_default)

        val strictMode = intent?.getBooleanExtra(EXTRA_STRICT_MODE, false) ?: false
        fallbackRemainingSeconds = intent?.getLongExtra(EXTRA_REMAINING_SECONDS, 0L) ?: 0L
        endTimestampMs = intent?.getLongExtra(EXTRA_END_TIMESTAMP_MS, 0L) ?: 0L
        if (endTimestampMs <= 0L && fallbackRemainingSeconds > 0L) {
            endTimestampMs = System.currentTimeMillis() + fallbackRemainingSeconds * 1000L
        }

        tvHeadline.text = getString(R.string.shield_headline_template, appName)
        tvSessionLabel.text = reasonLabel

        if (strictMode) {
            tvStatusPill.text = getString(R.string.shield_status_strict)
            tvStrictNote.visibility = View.VISIBLE
        } else {
            tvStatusPill.text = getString(R.string.shield_status_active)
            tvStrictNote.visibility = View.GONE
        }

        updateCountdownDisplay()
    }

    private fun updateCountdownDisplay() {
        val nowMs = System.currentTimeMillis()
        val remainingSec = if (endTimestampMs > 0L) {
            ((endTimestampMs - nowMs) / 1000L).coerceAtLeast(0L)
        } else {
            fallbackRemainingSeconds.coerceAtLeast(0L)
        }

        tvCountdown.text = formatDuration(remainingSec)

        if (endTimestampMs > 0L && nowMs >= endTimestampMs) {
            val (jsDay, minuteOfDay, secondOfMinute) = store.calendarFields(nowMs)
            val state = engine.pruneExpiredSession(store.loadState(), nowMs)
            val snapshot = engine.computeStatus(state, nowMs, jsDay, minuteOfDay, secondOfMinute)
            if (!snapshot.active) {
                finishAndRemoveTask()
            } else {
                endTimestampMs = snapshot.activeEndTimestampMs ?: (nowMs + snapshot.remainingSeconds * 1000L)
            }
        }
    }

    private fun formatDuration(totalSeconds: Long): String {
        val hours = totalSeconds / 3600L
        val minutes = (totalSeconds % 3600L) / 60L
        val seconds = totalSeconds % 60L
        return if (hours > 0L) {
            String.format(Locale.US, "%02d:%02d:%02d", hours, minutes, seconds)
        } else {
            String.format(Locale.US, "%02d:%02d", minutes, seconds)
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

    private fun returnToAtentiaAndFinish() {
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
        }
        startActivity(launchIntent)
        finishAndRemoveTask()
    }

    private fun navigateHomeAndFinish() {
        val homeIntent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(homeIntent)
        finishAndRemoveTask()
    }

    companion object {
        const val EXTRA_BLOCKED_PACKAGE = "extra_blocked_package"
        const val EXTRA_BLOCKED_APP_LABEL = "extra_blocked_app_label"
        const val EXTRA_REASON_LABEL = "extra_reason_label"
        const val EXTRA_STRICT_MODE = "extra_strict_mode"
        const val EXTRA_REMAINING_SECONDS = "extra_remaining_seconds"
        const val EXTRA_END_TIMESTAMP_MS = "extra_end_timestamp_ms"
    }
}
