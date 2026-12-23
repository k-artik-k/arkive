package app.arkive.diary.security

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PostCryptoTest {

    @Test
    fun lockAndUnlockRoundTripV3() {
        val secret = "quiet-notebook-pass"
        val body = "<p>Dear diary, today stayed quiet and clear.</p>"
        val locked = PostCrypto.lockPostBody(body, secret, null)

        assertTrue(locked.passphraseHash.startsWith("v2:"))
        assertTrue(locked.encryptedBody.startsWith("v3:"))
        assertTrue(PostCrypto.verifyPassphraseHash(secret, locked.passphraseHash))
        assertFalse(PostCrypto.verifyPassphraseHash("wrong-pass", locked.passphraseHash))

        val decrypted = PostCrypto.unlockPostBody(locked.passphraseHash, locked.encryptedBody, secret)
        assertEquals(body, decrypted)
    }
}
