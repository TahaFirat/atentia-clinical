package ch.atentia.clinical.shield.engine

import java.util.Locale

data class InstalledAppEntry(
    val id: String,
    val label: String,
    val isRecommendedDistractor: Boolean
)

object PackageAliasResolver {
    const val ATENTIA_PACKAGE = "ch.atentia.clinical"

    val NEVER_BLOCK_PACKAGES: Set<String> = setOf(
        ATENTIA_PACKAGE,
        "com.android.systemui",
        "android",
        "com.android.phone",
        "com.google.android.dialer",
        "com.android.server.telecom"
    )

    val RECOMMENDED_DISTRACTOR_PACKAGES: Set<String> = setOf(
        "com.instagram.android",
        "com.zhiliaoapp.musically",
        "com.ss.android.ugc.trill",
        "com.google.android.youtube",
        "com.twitter.android",
        "com.reddit.frontpage",
        "com.snapchat.android",
        "com.facebook.katana",
        "com.facebook.orca",
        "com.whatsapp",
        "com.discord",
        "com.instagram.barcelona",
        "tv.twitch.android.app",
        "com.pinterest"
    )

    private val ALIAS_TO_PACKAGES: Map<String, List<String>> = mapOf(
        "INSTAGRAM" to listOf("com.instagram.android"),
        "REELS_EXPLORE" to listOf("com.instagram.android"),
        "TIKTOK" to listOf("com.zhiliaoapp.musically", "com.ss.android.ugc.trill"),
        "YOUTUBE_SHORTS" to listOf("com.google.android.youtube"),
        "YOUTUBE" to listOf("com.google.android.youtube"),
        "X_TWITTER" to listOf("com.twitter.android"),
        "TWITTER" to listOf("com.twitter.android"),
        "SNAPCHAT" to listOf("com.snapchat.android"),
        "REDDIT" to listOf("com.reddit.frontpage"),
        "FACEBOOK" to listOf("com.facebook.katana"),
        "WHATSAPP" to listOf("com.whatsapp"),
        "DISCORD" to listOf("com.discord"),
        "THREADS" to listOf("com.instagram.barcelona"),
        "TWITCH" to listOf("tv.twitch.android.app"),
        "PINTEREST" to listOf("com.pinterest")
    )

    fun isRecommendedDistractor(packageName: String): Boolean {
        return packageName.trim() in RECOMMENDED_DISTRACTOR_PACKAGES
    }

    fun isNeverBlocked(packageName: String, selfPackage: String = ATENTIA_PACKAGE): Boolean {
        val trimmed = packageName.trim()
        return trimmed.isEmpty() || trimmed == selfPackage || trimmed in NEVER_BLOCK_PACKAGES
    }

    fun normalizeBlockedIds(
        rawIds: Collection<String>,
        selfPackage: String = ATENTIA_PACKAGE
    ): Set<String> {
        val result = linkedSetOf<String>()
        for (raw in rawIds) {
            val trimmed = raw.trim()
            if (trimmed.isEmpty()) continue
            val mapped = ALIAS_TO_PACKAGES[trimmed.uppercase(Locale.US)]
            if (mapped != null) {
                for (pkg in mapped) {
                    if (!isNeverBlocked(pkg, selfPackage)) {
                        result.add(pkg)
                    }
                }
            } else if (!isNeverBlocked(trimmed, selfPackage)) {
                result.add(trimmed)
            }
        }
        return result
    }

    fun sortInstalledApps(apps: List<InstalledAppEntry>): List<InstalledAppEntry> {
        return apps.sortedWith(
            compareByDescending<InstalledAppEntry> { it.isRecommendedDistractor }
                .thenBy { it.label.lowercase(Locale.US) }
                .thenBy { it.id }
        )
    }
}
