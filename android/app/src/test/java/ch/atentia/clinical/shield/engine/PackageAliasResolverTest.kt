package ch.atentia.clinical.shield.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PackageAliasResolverTest {

    @Test
    fun normalizeBlockedIds_resolvesAliasesAndPreservesExplicitPackages() {
        val normalized = PackageAliasResolver.normalizeBlockedIds(
            listOf("INSTAGRAM", "tiktok", "com.example.customapp", "  ")
        )
        assertTrue("com.instagram.android" in normalized)
        assertTrue("com.zhiliaoapp.musically" in normalized)
        assertTrue("com.ss.android.ugc.trill" in normalized)
        assertTrue("com.example.customapp" in normalized)
        assertEquals(4, normalized.size)
    }

    @Test
    fun normalizeBlockedIds_excludesSelfAndSystemPackages() {
        val normalized = PackageAliasResolver.normalizeBlockedIds(
            listOf(
                "ch.atentia.clinical",
                "com.android.systemui",
                "android",
                "com.android.phone",
                "com.google.android.dialer",
                "com.instagram.android"
            )
        )
        assertEquals(setOf("com.instagram.android"), normalized)
        assertTrue(PackageAliasResolver.isNeverBlocked("ch.atentia.clinical"))
        assertTrue(PackageAliasResolver.isNeverBlocked("com.android.systemui"))
    }

    @Test
    fun isRecommendedDistractor_identifiesSocialAppsOnly() {
        assertTrue(PackageAliasResolver.isRecommendedDistractor("com.instagram.android"))
        assertTrue(PackageAliasResolver.isRecommendedDistractor("com.google.android.youtube"))
        assertFalse(PackageAliasResolver.isRecommendedDistractor("com.android.calculator2"))
    }

    @Test
    fun sortInstalledApps_placesDistractorsFirstThenAlphabetical() {
        val unsorted = listOf(
            InstalledAppEntry("com.notes.app", "Notes", false),
            InstalledAppEntry("com.google.android.youtube", "YouTube", true),
            InstalledAppEntry("com.calendar.app", "Calendar", false),
            InstalledAppEntry("com.instagram.android", "Instagram", true)
        )
        val sorted = PackageAliasResolver.sortInstalledApps(unsorted)
        assertEquals(
            listOf(
                "com.instagram.android",
                "com.google.android.youtube",
                "com.calendar.app",
                "com.notes.app"
            ),
            sorted.map { it.id }
        )
    }
}
