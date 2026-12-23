package app.arkive.diary.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.io.File
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Hardware-backed Android Keystore AES-256-GCM storage for sensitive auth tokens and local lock settings.
 */
class SecureStorage(context: Context) {

    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences(PREFS_FILE, Context.MODE_PRIVATE)

    private fun getOrCreateMasterKey(): SecretKey {
        val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = ks.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    private fun encryptString(plaintext: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateMasterKey())
        val iv = cipher.iv
        val ct = cipher.doFinal(plaintext.toByteArray(StandardCharsets.UTF_8))
        return "${Base64.encodeToString(iv, Base64.NO_WRAP)}:${Base64.encodeToString(ct, Base64.NO_WRAP)}"
    }

    private fun decryptString(blob: String): String? {
        val parts = blob.split(":")
        if (parts.size != 2) return null
        return try {
            val iv = Base64.decode(parts[0], Base64.NO_WRAP)
            val ct = Base64.decode(parts[1], Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateMasterKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(ct), StandardCharsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    fun saveToken(token: String) {
        if (token.isBlank()) {
            prefs.edit().remove(KEY_TOKEN).apply()
            return
        }
        val encrypted = encryptString(token)
        prefs.edit().putString(KEY_TOKEN, encrypted).apply()
    }

    fun loadToken(): String {
        val stored = prefs.getString(KEY_TOKEN, null) ?: return ""
        return decryptString(stored) ?: ""
    }

    fun saveLastUserId(userId: String) {
        if (userId.isBlank()) return
        prefs.edit().putString(KEY_LAST_USER_ID, userId).apply()
    }

    fun loadLastUserId(): String = prefs.getString(KEY_LAST_USER_ID, "") ?: ""

    fun clearToken() {
        prefs.edit().remove(KEY_TOKEN).apply()
    }

    fun isBiometricEnabled(userId: String): Boolean {
        if (userId.isBlank()) return false
        return prefs.getBoolean("$KEY_BIO_PREFIX$userId", false)
    }

    fun setBiometricEnabled(userId: String, enabled: Boolean) {
        if (userId.isBlank()) return
        prefs.edit().putBoolean("$KEY_BIO_PREFIX$userId", enabled).apply()
    }

    fun saveCachedAppearance(theme: String, accentHex: String) {
        prefs.edit()
            .putString(KEY_THEME, theme)
            .putString(KEY_ACCENT, accentHex)
            .apply()
    }

    fun loadCachedTheme(): String = prefs.getString(KEY_THEME, "slate") ?: "slate"

    fun loadCachedAccent(): String = prefs.getString(KEY_ACCENT, "#b94d3f") ?: "#b94d3f"

    fun saveOfflineSnapshot(userId: String, jsonText: String) {
        if (userId.isBlank()) return
        encryptToFile(File(appContext.filesDir, "arkive_cache_${userId}.enc"), jsonText)
    }

    fun loadOfflineSnapshot(userId: String): String? {
        if (userId.isBlank()) return null
        return decryptFromFile(File(appContext.filesDir, "arkive_cache_${userId}.enc"))
    }

    fun savePendingOutbox(userId: String, jsonText: String) {
        if (userId.isBlank()) return
        encryptToFile(File(appContext.filesDir, "arkive_outbox_${userId}.enc"), jsonText)
    }

    fun loadPendingOutbox(userId: String): String? {
        if (userId.isBlank()) return null
        return decryptFromFile(File(appContext.filesDir, "arkive_outbox_${userId}.enc"))
    }

    fun clearOfflineData() {
        prefs.edit().remove(KEY_LAST_USER_ID).apply()
        appContext.filesDir.listFiles()?.forEach { file ->
            if (file.name.startsWith("arkive_cache_") || file.name.startsWith("arkive_outbox_")) {
                file.delete()
            }
        }
    }

    private fun encryptToFile(file: File, plaintext: String) {
        runCatching {
            file.writeText(encryptString(plaintext), StandardCharsets.UTF_8)
        }
    }

    private fun decryptFromFile(file: File): String? {
        if (!file.exists()) return null
        return runCatching {
            decryptString(file.readText(StandardCharsets.UTF_8))
        }.getOrNull()
    }

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "arkive_secure_prefs_key_v1"
        private const val PREFS_FILE = "arkive_secure_store"
        private const val KEY_TOKEN = "auth_jwt_enc"
        private const val KEY_BIO_PREFIX = "biometric_lock_"
        private const val KEY_THEME = "cached_theme"
        private const val KEY_ACCENT = "cached_accent"
        private const val KEY_LAST_USER_ID = "last_user_id"
    }
}
