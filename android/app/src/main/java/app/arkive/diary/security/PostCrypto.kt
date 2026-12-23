package app.arkive.diary.security

import java.nio.charset.StandardCharsets
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.spec.MGF1ParameterSpec
import java.security.spec.X509EncodedKeySpec
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * 100% format-compatible port of web `src/utils/postCrypto.js` (`v3:` AES-256-GCM + PBKDF2-HMAC-SHA256 + RSA-OAEP).
 * Uses java.util.Base64 so both Android (API 26+) and pure JVM unit tests run cleanly.
 */
object PostCrypto {

    private const val PBKDF2_ITERATIONS = 100_000
    private val secureRandom = SecureRandom()

    data class LockResult(
        val passphraseHash: String,
        val encryptedBody: String,
        val recoveryKeyWrap: String?,
    )

    private fun toBase64(bytes: ByteArray): String = Base64.getEncoder().encodeToString(bytes)

    private fun fromBase64(text: String): ByteArray = Base64.getDecoder().decode(text.trim())

    private fun pbkdf2(passwordWithDomain: String, salt: ByteArray): ByteArray {
        val spec = PBEKeySpec(passwordWithDomain.toCharArray(), salt, PBKDF2_ITERATIONS, 256)
        val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        return factory.generateSecret(spec).encoded
    }

    private fun sha256(text: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(text.toByteArray(StandardCharsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    private fun wrapCekForRecovery(cekBytes: ByteArray, spkiPublicKeyB64: String?): String? {
        if (spkiPublicKeyB64.isNullOrBlank()) return null
        return try {
            val spkiBytes = fromBase64(spkiPublicKeyB64)
            val publicKey = KeyFactory.getInstance("RSA").generatePublic(X509EncodedKeySpec(spkiBytes))
            val cipher = Cipher.getInstance("RSA/ECB/OAEPPadding")
            val oaepSpec = javax.crypto.spec.OAEPParameterSpec(
                "SHA-256",
                "MGF1",
                MGF1ParameterSpec.SHA256,
                javax.crypto.spec.PSource.PSpecified.DEFAULT
            )
            cipher.init(Cipher.ENCRYPT_MODE, publicKey, oaepSpec)
            toBase64(cipher.doFinal(cekBytes))
        } catch (_: Exception) {
            null
        }
    }

    fun verifyPassphraseHash(passphrase: String, storedHash: String?): Boolean {
        if (storedHash.isNullOrBlank()) return false
        if (storedHash.startsWith("v2:")) {
            val parts = storedHash.split(":")
            if (parts.size != 3) return false
            val salt = fromBase64(parts[1])
            val expected = fromBase64(parts[2])
            val derived = pbkdf2("arkive-auth:$passphrase", salt)
            return MessageDigest.isEqual(derived, expected)
        }
        return sha256(passphrase) == storedHash
    }

    fun lockPostBody(
        plaintext: String,
        passphrase: String,
        recoveryPublicKeyB64: String? = null,
    ): LockResult {
        val authSalt = ByteArray(16).apply { secureRandom.nextBytes(this) }
        val authHashBytes = pbkdf2("arkive-auth:$passphrase", authSalt)
        val passphraseHash = "v2:${toBase64(authSalt)}:${toBase64(authHashBytes)}"

        val cekBytes = ByteArray(32).apply { secureRandom.nextBytes(this) }
        val cekKey = SecretKeySpec(cekBytes, "AES")

        val bodyIv = ByteArray(12).apply { secureRandom.nextBytes(this) }
        val bodyCipher = Cipher.getInstance("AES/GCM/NoPadding")
        bodyCipher.init(Cipher.ENCRYPT_MODE, cekKey, GCMParameterSpec(128, bodyIv))
        val bodyCt = bodyCipher.doFinal(plaintext.toByteArray(StandardCharsets.UTF_8))

        val wrapSalt = ByteArray(16).apply { secureRandom.nextBytes(this) }
        val wrapIv = ByteArray(12).apply { secureRandom.nextBytes(this) }
        val wrapKeyBytes = pbkdf2("arkive-wrap:$passphrase", wrapSalt)
        val wrapKey = SecretKeySpec(wrapKeyBytes, "AES")
        val wrapCipher = Cipher.getInstance("AES/GCM/NoPadding")
        wrapCipher.init(Cipher.ENCRYPT_MODE, wrapKey, GCMParameterSpec(128, wrapIv))
        val wrappedCek = wrapCipher.doFinal(cekBytes)

        val encryptedBody = listOf(
            "v3",
            toBase64(wrapSalt),
            toBase64(wrapIv),
            toBase64(wrappedCek),
            toBase64(bodyIv),
            toBase64(bodyCt),
        ).joinToString(":")

        val recoveryWrap = wrapCekForRecovery(cekBytes, recoveryPublicKeyB64)
        return LockResult(passphraseHash, encryptedBody, recoveryWrap)
    }

    fun unlockPostBody(
        passphraseHash: String?,
        encryptedBody: String?,
        passphrase: String,
    ): String {
        require(verifyPassphraseHash(passphrase, passphraseHash)) { "Incorrect passphrase." }
        if (encryptedBody.isNullOrBlank()) return ""

        if (encryptedBody.startsWith("v3:")) {
            val parts = encryptedBody.split(":")
            require(parts.size == 6) { "Corrupted encrypted post format." }
            val wrapSalt = fromBase64(parts[1])
            val wrapIv = fromBase64(parts[2])
            val wrappedCek = fromBase64(parts[3])
            val bodyIv = fromBase64(parts[4])
            val bodyCt = fromBase64(parts[5])

            val wrapKeyBytes = pbkdf2("arkive-wrap:$passphrase", wrapSalt)
            val wrapKey = SecretKeySpec(wrapKeyBytes, "AES")
            val unwrapCipher = Cipher.getInstance("AES/GCM/NoPadding")
            unwrapCipher.init(Cipher.DECRYPT_MODE, wrapKey, GCMParameterSpec(128, wrapIv))
            val cekBytes = unwrapCipher.doFinal(wrappedCek)

            val cekKey = SecretKeySpec(cekBytes, "AES")
            val bodyCipher = Cipher.getInstance("AES/GCM/NoPadding")
            bodyCipher.init(Cipher.DECRYPT_MODE, cekKey, GCMParameterSpec(128, bodyIv))
            return String(bodyCipher.doFinal(bodyCt), StandardCharsets.UTF_8)
        }

        if (encryptedBody.startsWith("v2:")) {
            val parts = encryptedBody.split(":")
            require(parts.size == 4) { "Corrupted encrypted post format." }
            val salt = fromBase64(parts[1])
            val iv = fromBase64(parts[2])
            val ct = fromBase64(parts[3])
            val legacyKey = SecretKeySpec(pbkdf2("arkive-enc:$passphrase", salt), "AES")
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, legacyKey, GCMParameterSpec(128, iv))
            return String(cipher.doFinal(ct), StandardCharsets.UTF_8)
        }

        throw IllegalStateException("Legacy V1 encrypted posts must be opened on desktop first.")
    }

    fun unlockPostBodyWithCek(encryptedBody: String?, cekB64: String): String {
        if (encryptedBody.isNullOrBlank()) return ""
        require(encryptedBody.startsWith("v3:")) { "Encrypted payload does not support recovery keys." }
        val parts = encryptedBody.split(":")
        require(parts.size == 6) { "Corrupted encrypted post format." }
        val cekBytes = fromBase64(cekB64)
        val bodyIv = fromBase64(parts[4])
        val bodyCt = fromBase64(parts[5])
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(cekBytes, "AES"), GCMParameterSpec(128, bodyIv))
        return String(cipher.doFinal(bodyCt), StandardCharsets.UTF_8)
    }
}
