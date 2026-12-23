package app.arkive.diary

import app.arkive.diary.data.model.Post
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ArkiveWidgetHelperTest {

    @Test
    fun safeWidgetEntryFilterRejectsLockedDraftScheduledAndDeleted() {
        val clean = Post(id = "1", title = "Quiet morning", body = "<p>Tea by the window.</p>")
        assertTrue(ArkiveWidgetHelper.isSafeWidgetEntry(clean))

        assertFalse(ArkiveWidgetHelper.isSafeWidgetEntry(clean.copy(passphraseHash = "v2:hash")))
        assertFalse(ArkiveWidgetHelper.isSafeWidgetEntry(clean.copy(encryptedBody = "v3:cipher")))
        assertFalse(ArkiveWidgetHelper.isSafeWidgetEntry(clean.copy(isTimeLocked = true)))
        assertFalse(ArkiveWidgetHelper.isSafeWidgetEntry(clean.copy(isDraft = true)))
        assertFalse(ArkiveWidgetHelper.isSafeWidgetEntry(clean.copy(isScheduled = true)))
        assertFalse(ArkiveWidgetHelper.isSafeWidgetEntry(clean.copy(deletedAt = "2026-12-23T00:00:00Z")))
    }

    @Test
    fun formatShortDateParsesIsoPrefixGracefully() {
        val formatted = ArkiveWidgetHelper.formatShortDate("2026-12-23T14:00:00Z")
        assertTrue(formatted.contains("2026"))
        assertEquals("not-a-date", ArkiveWidgetHelper.formatShortDate("not-a-date"))
    }
}
