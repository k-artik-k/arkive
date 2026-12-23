package app.arkive.diary.data.api

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import app.arkive.diary.BuildConfig
import app.arkive.diary.data.model.*
import app.arkive.diary.security.SecureStorage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.UUID

class ArkiveApiException(
    val status: Int,
    val code: String?,
    override val message: String,
    val isNetworkError: Boolean = false,
) : Exception(message)

class ArkiveApiClient(private val storage: SecureStorage) {

    val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        encodeDefaults = true
        explicitNulls = false
    }

    private val bitmapCache = object : LruCache<String, Bitmap>(24 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap): Int = value.byteCount
    }

    val apiOrigin: String = BuildConfig.API_ORIGIN.trimEnd('/')
    val apiBase: String = "$apiOrigin/api"

    fun resolveMediaUrl(rawUrl: String): String {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) return ""
        return if (trimmed.startsWith("/")) "$apiOrigin$trimmed" else trimmed
    }

    fun googleAuthUrl(redirect: String = "/"): String =
        "$apiBase/auth/google?client=mobile&redirect=${enc(redirect)}"

    fun recoverWithGoogleUrl(redirect: String = "/"): String =
        "$apiBase/auth/google?client=mobile&mode=recover&redirect=${enc(redirect)}"

    private fun enc(value: String): String = URLEncoder.encode(value, "UTF-8")

    private suspend fun requestRaw(
        path: String,
        method: String = "GET",
        bodyJson: JsonObject? = null,
    ): String = withContext(Dispatchers.IO) {
        val url = URL("$apiBase$path")
        var conn: HttpURLConnection? = null
        try {
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 15_000
                readTimeout = 20_000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("X-Arkive-Client", "mobile")
                val token = storage.loadToken()
                if (token.isNotBlank()) {
                    setRequestProperty("Authorization", "Bearer $token")
                }
                if (bodyJson != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }
            }

            if (bodyJson != null) {
                val payload = bodyJson.toString().toByteArray(StandardCharsets.UTF_8)
                conn.outputStream.use { it.write(payload) }
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
            val text = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() } ?: ""

            if (code !in 200..299) {
                var errMsg = "Request failed ($code)"
                var errCode: String? = null
                try {
                    val obj = json.parseToJsonElement(text).jsonObject
                    errMsg = obj["error"]?.jsonPrimitive?.content ?: errMsg
                    errCode = obj["code"]?.jsonPrimitive?.content
                } catch (_: Exception) {
                }
                throw ArkiveApiException(code, errCode, errMsg)
            }

            text
        } catch (e: ArkiveApiException) {
            throw e
        } catch (e: Exception) {
            throw ArkiveApiException(
                status = 0,
                code = "NETWORK_ERROR",
                message = e.message ?: "Unable to connect to arKive servers.",
                isNetworkError = true,
            )
        } finally {
            conn?.disconnect()
        }
    }

    // ── Auth ──

    suspend fun login(identifier: String, password: String): AuthSessionResponse {
        val raw = requestRaw(
            "/auth/login",
            method = "POST",
            bodyJson = buildJsonObject {
                put("identifier", identifier.trim())
                put("password", password)
            }
        )
        val parsed = json.decodeFromString<AuthSessionResponse>(raw)
        parsed.token?.let { if (it.isNotBlank()) storage.saveToken(it) }
        return parsed
    }

    suspend fun register(email: String, password: String, username: String): AuthSessionResponse {
        val raw = requestRaw(
            "/auth/register",
            method = "POST",
            bodyJson = buildJsonObject {
                put("email", email.trim())
                put("password", password)
                put("username", username.trim())
            }
        )
        val parsed = json.decodeFromString<AuthSessionResponse>(raw)
        parsed.token?.let { if (it.isNotBlank()) storage.saveToken(it) }
        return parsed
    }

    suspend fun forgotPassword(identifier: String, recoveryCode: String, newPassword: String): OkResponse {
        val raw = requestRaw(
            "/auth/forgot-password",
            method = "POST",
            bodyJson = buildJsonObject {
                put("identifier", identifier.trim())
                put("recovery_code", recoveryCode.trim())
                put("new_password", newPassword)
            }
        )
        return json.decodeFromString(raw)
    }

    suspend fun logout() {
        try {
            requestRaw("/auth/logout", method = "POST")
        } finally {
            storage.clearToken()
        }
    }

    suspend fun logoutAll(includeCurrent: Boolean): OkResponse {
        val raw = requestRaw(
            "/auth/logout-all",
            method = "POST",
            bodyJson = buildJsonObject {
                put("include_current", includeCurrent)
            }
        )
        val parsed = json.decodeFromString<JsonObject>(raw)
        val refreshed = parsed["token"]?.jsonPrimitive?.content
        if (includeCurrent) {
            storage.clearToken()
        } else if (!refreshed.isNullOrBlank()) {
            storage.saveToken(refreshed)
        }
        return OkResponse(ok = true)
    }

    suspend fun updatePassword(newPassword: String, currentPassword: String = ""): OkResponse {
        val raw = requestRaw(
            "/auth/password",
            method = "PUT",
            bodyJson = buildJsonObject {
                put("password", newPassword)
                if (currentPassword.isNotBlank()) put("current_password", currentPassword)
            }
        )
        val parsed = json.decodeFromString<JsonObject>(raw)
        val refreshed = parsed["token"]?.jsonPrimitive?.content
        if (!refreshed.isNullOrBlank()) storage.saveToken(refreshed)
        return OkResponse(ok = true)
    }

    suspend fun deleteAccount() {
        requestRaw("/auth/account", method = "DELETE")
        storage.clearToken()
    }

    // ── Profile & Security ──

    suspend fun getProfile(): AuthSessionResponse =
        json.decodeFromString(requestRaw("/profile"))

    suspend fun updateProfile(
        username: String? = null,
        displayName: String? = null,
        avatarUrl: String? = null,
        removeAvatar: Boolean = false,
        preferencesJson: JsonObject? = null,
    ): ProfileEnvelope {
        val body = buildJsonObject {
            if (username != null) put("username", username)
            if (displayName != null) put("display_name", displayName)
            if (removeAvatar) {
                put("avatar_url", JsonNull)
            } else if (avatarUrl != null) {
                put("avatar_url", avatarUrl)
            }
            if (preferencesJson != null) put("preferences", preferencesJson)
        }
        return json.decodeFromString(requestRaw("/profile", method = "PUT", bodyJson = body))
    }

    suspend fun setAppPin(pin: String, currentPin: String = "", accountPassword: String = ""): ProfileEnvelope {
        val body = buildJsonObject {
            put("pin", pin)
            if (currentPin.isNotBlank()) put("current_pin", currentPin)
            if (accountPassword.isNotBlank()) put("password", accountPassword)
        }
        return json.decodeFromString(requestRaw("/profile/pin", method = "PUT", bodyJson = body))
    }

    suspend fun verifyAppPin(pin: String): Boolean {
        val raw = requestRaw(
            "/profile/pin/verify",
            method = "POST",
            bodyJson = buildJsonObject { put("pin", pin) }
        )
        return json.decodeFromString<OkResponse>(raw).ok
    }

    suspend fun generateRecoveryCode(): ProfileEnvelope =
        json.decodeFromString(requestRaw("/profile/recovery-code", method = "POST", bodyJson = buildJsonObject {}))

    suspend fun getMomentum(dates: List<String>): MomentumResponse {
        val qs = if (dates.isNotEmpty()) "?dates=${enc(dates.joinToString(","))}" else ""
        return json.decodeFromString(requestRaw("/profile/momentum$qs"))
    }

    suspend fun getActivity(): ActivityResponse =
        json.decodeFromString(requestRaw("/activity"))

    // ── Posts ──

    suspend fun getPosts(
        page: Int = 0,
        search: String = "",
        tagId: String = "",
        drafts: Boolean = false,
        scheduled: Boolean = false,
        excludePinned: Boolean = false,
    ): PostsFeedResponse {
        val parts = mutableListOf<String>()
        if (page > 0) parts += "page=$page"
        if (search.isNotBlank()) parts += "search=${enc(search)}"
        if (tagId.isNotBlank()) parts += "tag=${enc(tagId)}"
        if (drafts) parts += "drafts=1" else if (scheduled) parts += "scheduled=1"
        if (excludePinned) parts += "exclude_pinned=1"
        val qs = if (parts.isEmpty()) "" else "?${parts.joinToString("&")}"
        return json.decodeFromString(requestRaw("/posts$qs"))
    }

    suspend fun getPinnedPosts(
        search: String = "",
        tagId: String = "",
        drafts: Boolean = false,
        scheduled: Boolean = false,
    ): PostsFeedResponse {
        val parts = mutableListOf<String>()
        if (search.isNotBlank()) parts += "search=${enc(search)}"
        if (tagId.isNotBlank()) parts += "tag=${enc(tagId)}"
        if (drafts) parts += "drafts=1" else if (scheduled) parts += "scheduled=1"
        val qs = if (parts.isEmpty()) "" else "?${parts.joinToString("&")}"
        return json.decodeFromString(requestRaw("/posts/pinned$qs"))
    }

    suspend fun getPost(id: String): PostEnvelope =
        json.decodeFromString(requestRaw("/posts/${enc(id)}"))

    suspend fun getPostIds(): PostIdsResponse =
        json.decodeFromString(requestRaw("/posts/ids"))

    suspend fun getOnThisDay(monthDay: String, year: String): OnThisDayResponse =
        json.decodeFromString(requestRaw("/posts/on-this-day?monthDay=${enc(monthDay)}&year=${enc(year)}"))

    suspend fun getDueVanishPosts(): VanishDueResponse =
        json.decodeFromString(requestRaw("/posts/vanish-due"))

    suspend fun getTrash(): PostsFeedResponse =
        json.decodeFromString(requestRaw("/posts/trash"))

    suspend fun emptyTrash(): OkResponse =
        json.decodeFromString(requestRaw("/posts/trash/empty", method = "DELETE"))

    suspend fun getCalendar(year: Int, includeAll: Boolean): CalendarResponse =
        json.decodeFromString(requestRaw("/posts/calendar?year=$year${if (includeAll) "&includeAll=1" else ""}"))

    suspend fun getLinkCandidates(query: String = ""): LinkCandidatesResponse =
        json.decodeFromString(requestRaw("/posts/link-candidates?q=${enc(query)}"))

    suspend fun createPost(
        title: String,
        subtitle: String,
        body: String,
        isDraft: Boolean,
        isPinned: Boolean = false,
        passphraseHash: String? = null,
        encryptedBody: String? = null,
        recoveryKeyWrap: String? = null,
        dateTag: String? = null,
        clientToday: String? = null,
        scheduledAt: String? = null,
        vanishAt: String? = null,
        unlockAt: String? = null,
        spaceId: String? = null,
        tagIds: List<String> = emptyList(),
        quickThought: Boolean = false,
    ): PostEnvelope {
        val payload = buildJsonObject {
            put("title", title)
            put("subtitle", subtitle)
            put("body", body)
            put("is_markdown", false)
            put("is_draft", isDraft)
            put("is_pinned", isPinned)
            if (passphraseHash != null) put("passphrase_hash", passphraseHash)
            if (encryptedBody != null) put("encrypted_body", encryptedBody)
            if (recoveryKeyWrap != null) put("recovery_key_wrap", recoveryKeyWrap)
            if (!dateTag.isNullOrBlank()) put("date_tag", dateTag)
            if (!clientToday.isNullOrBlank()) put("client_today", clientToday)
            if (!scheduledAt.isNullOrBlank()) put("scheduled_at", scheduledAt)
            if (!vanishAt.isNullOrBlank()) put("vanish_at", vanishAt)
            if (!unlockAt.isNullOrBlank()) put("unlock_at", unlockAt)
            if (!spaceId.isNullOrBlank()) put("space_id", spaceId)
            put("tag_ids", buildJsonArray { tagIds.forEach { add(JsonPrimitive(it)) } })
            if (quickThought) put("quick_thought", true)
        }
        return json.decodeFromString(requestRaw("/posts", method = "POST", bodyJson = payload))
    }

    suspend fun updatePost(id: String, updates: JsonObject): PostEnvelope =
        json.decodeFromString(requestRaw("/posts/${enc(id)}", method = "PUT", bodyJson = updates))

    suspend fun deletePost(id: String, permanent: Boolean = false): DeletePostResponse =
        json.decodeFromString(requestRaw("/posts/${enc(id)}${if (permanent) "?permanent=1" else ""}", method = "DELETE"))

    suspend fun getPostEditors(postId: String): PostEditorsResponse =
        json.decodeFromString(requestRaw("/posts/${enc(postId)}/editors"))

    suspend fun updatePostEditors(postId: String, editorIds: List<String>): OkResponse =
        json.decodeFromString(
            requestRaw(
                "/posts/${enc(postId)}/editors",
                method = "PUT",
                bodyJson = buildJsonObject {
                    put("editor_ids", buildJsonArray { editorIds.forEach { add(JsonPrimitive(it)) } })
                }
            )
        )

    suspend fun respondDeleteRequest(postId: String, decision: String): DeleteRespondResponse =
        json.decodeFromString(
            requestRaw(
                "/posts/${enc(postId)}/delete-request/respond",
                method = "POST",
                bodyJson = buildJsonObject { put("decision", decision) }
            )
        )

    suspend fun restorePost(id: String): PostEnvelope =
        json.decodeFromString(requestRaw("/posts/${enc(id)}/restore", method = "POST"))

    suspend fun recoverPost(id: String, password: String? = null, recoveryCode: String? = null): RecoverCekResponse {
        val body = buildJsonObject {
            if (!password.isNullOrBlank()) put("password", password)
            if (!recoveryCode.isNullOrBlank()) put("recovery_code", recoveryCode)
        }
        return json.decodeFromString(requestRaw("/posts/${enc(id)}/recover", method = "POST", bodyJson = body))
    }

    suspend fun bulkPosts(postIds: List<String>, action: String, spaceId: String? = null, tagId: String? = null): OkResponse {
        val body = buildJsonObject {
            put("post_ids", buildJsonArray { postIds.forEach { add(JsonPrimitive(it)) } })
            put("action", action)
            if (spaceId != null) put("space_id", spaceId)
            if (tagId != null) put("tag_id", tagId)
        }
        return json.decodeFromString(requestRaw("/posts/bulk", method = "POST", bodyJson = body))
    }

    suspend fun toggleReaction(postId: String, emoji: String): ReactionToggleResponse =
        json.decodeFromString(
            requestRaw("/posts/${enc(postId)}/reactions", method = "POST", bodyJson = buildJsonObject { put("emoji", emoji) })
        )

    suspend fun addComment(postId: String, body: String): CommentEnvelope =
        json.decodeFromString(
            requestRaw("/posts/${enc(postId)}/comments", method = "POST", bodyJson = buildJsonObject { put("body", body) })
        )

    suspend fun deleteComment(postId: String, commentId: String): OkResponse =
        json.decodeFromString(requestRaw("/posts/${enc(postId)}/comments/${enc(commentId)}", method = "DELETE"))

    // ── Spaces ──

    suspend fun getSpaces(): SpacesResponse = json.decodeFromString(requestRaw("/spaces"))

    suspend fun getSpace(id: String): SpaceEnvelope =
        json.decodeFromString(requestRaw("/spaces/${enc(id)}"))

    suspend fun createSpace(
        name: String,
        icon: String = "icon:notebook",
        tagId: String? = null,
        showInMenu: Boolean = true,
    ): SpaceEnvelope {
        val body = buildJsonObject {
            put("name", name.trim())
            put("icon", icon)
            if (!tagId.isNullOrBlank()) put("tag_id", tagId)
            put("show_in_menu", showInMenu)
        }
        return json.decodeFromString(requestRaw("/spaces", method = "POST", bodyJson = body))
    }

    suspend fun updateSpace(
        id: String,
        name: String,
        icon: String,
        tagId: String?,
        showInMenu: Boolean,
        showCalendar: Boolean,
    ): SpaceEnvelope {
        val body = buildJsonObject {
            put("name", name.trim())
            put("icon", icon)
            if (tagId.isNullOrBlank()) put("tag_id", JsonNull) else put("tag_id", tagId)
            put("show_in_menu", showInMenu)
            put("show_calendar", showCalendar)
        }
        return json.decodeFromString(requestRaw("/spaces/${enc(id)}", method = "PUT", bodyJson = body))
    }

    suspend fun deleteSpace(id: String): OkResponse =
        json.decodeFromString(requestRaw("/spaces/${enc(id)}", method = "DELETE"))

    suspend fun leaveSpace(id: String): OkResponse =
        json.decodeFromString(requestRaw("/spaces/${enc(id)}/leave", method = "POST"))

    suspend fun regenerateSpaceLink(id: String): SpaceEnvelope =
        json.decodeFromString(requestRaw("/spaces/${enc(id)}/regenerate-link", method = "POST"))

    suspend fun updateSpacePreferences(id: String, hidden: Boolean? = null, muted: Boolean? = null): OkResponse {
        val body = buildJsonObject {
            if (hidden != null) put("hidden", hidden)
            if (muted != null) put("muted", muted)
        }
        return json.decodeFromString(requestRaw("/spaces/${enc(id)}/preferences", method = "POST", bodyJson = body))
    }

    suspend fun getSpacePosts(
        spaceId: String,
        page: Int = 0,
        search: String = "",
        tagId: String = "",
        excludePinned: Boolean = false,
    ): PostsFeedResponse {
        val parts = mutableListOf<String>()
        if (page > 0) parts += "page=$page"
        if (search.isNotBlank()) parts += "search=${enc(search)}"
        if (tagId.isNotBlank()) parts += "tag=${enc(tagId)}"
        if (excludePinned) parts += "exclude_pinned=1"
        val qs = if (parts.isEmpty()) "" else "?${parts.joinToString("&")}"
        return json.decodeFromString(requestRaw("/spaces/${enc(spaceId)}/posts$qs"))
    }

    suspend fun getSpaceGallery(spaceId: String, page: Int = 0): GalleryResponse =
        json.decodeFromString(requestRaw("/spaces/${enc(spaceId)}/gallery?page=$page"))

    suspend fun getSpaceCalendar(spaceId: String, year: Int, includeAll: Boolean = false): CalendarResponse =
        json.decodeFromString(requestRaw("/spaces/${enc(spaceId)}/calendar?year=$year${if (includeAll) "&includeAll=1" else ""}"))

    suspend fun getSpaceMembers(spaceId: String): SpaceMembersResponse =
        json.decodeFromString(requestRaw("/spaces/${enc(spaceId)}/members"))

    suspend fun addSpaceMember(spaceId: String, username: String, role: String = "reader"): SpaceMemberEnvelope =
        json.decodeFromString(
            requestRaw(
                "/spaces/${enc(spaceId)}/members",
                method = "POST",
                bodyJson = buildJsonObject {
                    put("username", username.trim())
                    put("role", role)
                }
            )
        )

    suspend fun updateSpaceMemberRole(spaceId: String, username: String, role: String): SpaceMemberEnvelope =
        json.decodeFromString(
            requestRaw(
                "/spaces/${enc(spaceId)}/members/${enc(username)}",
                method = "PUT",
                bodyJson = buildJsonObject { put("role", role) }
            )
        )

    suspend fun removeSpaceMember(spaceId: String, username: String): OkResponse =
        json.decodeFromString(requestRaw("/spaces/${enc(spaceId)}/members/${enc(username)}", method = "DELETE"))

    // ── Tags, Templates, People ──

    suspend fun getTags(): TagsResponse = json.decodeFromString(requestRaw("/tags"))

    suspend fun createTag(name: String, pillColor: String, textColor: String): TagEnvelope =
        json.decodeFromString(
            requestRaw(
                "/tags",
                method = "POST",
                bodyJson = buildJsonObject {
                    put("name", name.trim())
                    put("pill_color", pillColor)
                    put("text_color", textColor)
                }
            )
        )

    suspend fun updateTag(id: String, name: String, pillColor: String, textColor: String): TagEnvelope =
        json.decodeFromString(
            requestRaw(
                "/tags/${enc(id)}",
                method = "PUT",
                bodyJson = buildJsonObject {
                    put("name", name.trim())
                    put("pill_color", pillColor)
                    put("text_color", textColor)
                }
            )
        )

    suspend fun deleteTag(id: String): OkResponse =
        json.decodeFromString(requestRaw("/tags/${enc(id)}", method = "DELETE"))

    suspend fun getTemplates(): TemplatesResponse = json.decodeFromString(requestRaw("/templates"))

    suspend fun createTemplate(name: String, subtitle: String, body: String): TemplateEnvelope =
        json.decodeFromString(
            requestRaw(
                "/templates",
                method = "POST",
                bodyJson = buildJsonObject {
                    put("name", name.trim())
                    put("subtitle", subtitle.trim())
                    put("body", body)
                }
            )
        )

    suspend fun deleteTemplate(id: String): OkResponse =
        json.decodeFromString(requestRaw("/templates/${enc(id)}", method = "DELETE"))

    suspend fun getPeople(): PeopleResponse = json.decodeFromString(requestRaw("/people"))

    suspend fun getBlockedUsers(): BlockedUsersResponse = json.decodeFromString(requestRaw("/people/blocked"))

    suspend fun blockUser(username: String): OkResponse =
        json.decodeFromString(
            requestRaw(
                "/people/block",
                method = "POST",
                bodyJson = buildJsonObject { put("username", username.trim().removePrefix("@")) }
            )
        )

    suspend fun unblockUser(username: String): OkResponse =
        json.decodeFromString(requestRaw("/people/block/${enc(username.trim().removePrefix("@"))}", method = "DELETE"))

    // ── Media & Data Export/Import ──

    suspend fun uploadMedia(bytes: ByteArray, fileName: String, mimeType: String): MediaUploadResponse =
        withContext(Dispatchers.IO) {
            val boundary = "----ArkiveBoundary${UUID.randomUUID()}"
            val url = URL("$apiBase/media")
            var conn: HttpURLConnection? = null
            try {
                conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    doOutput = true
                    connectTimeout = 20_000
                    readTimeout = 30_000
                    setRequestProperty("Accept", "application/json")
                    setRequestProperty("X-Arkive-Client", "mobile")
                    setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
                    val token = storage.loadToken()
                    if (token.isNotBlank()) setRequestProperty("Authorization", "Bearer $token")
                }

                DataOutputStream(conn.outputStream).use { out ->
                    out.writeBytes("--$boundary\r\n")
                    out.writeBytes("Content-Disposition: form-data; name=\"file\"; filename=\"$fileName\"\r\n")
                    out.writeBytes("Content-Type: $mimeType\r\n\r\n")
                    out.write(bytes)
                    out.writeBytes("\r\n--$boundary--\r\n")
                    out.flush()
                }

                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
                val text = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() } ?: ""
                if (code !in 200..299) {
                    val err = try {
                        json.parseToJsonElement(text).jsonObject["error"]?.jsonPrimitive?.content ?: "Upload failed ($code)"
                    } catch (_: Exception) {
                        "Upload failed ($code)"
                    }
                    throw ArkiveApiException(code, null, err)
                }
                json.decodeFromString(text)
            } finally {
                conn?.disconnect()
            }
        }

    suspend fun loadBitmap(rawUrl: String): Bitmap? = withContext(Dispatchers.IO) {
        val resolved = resolveMediaUrl(rawUrl)
        if (resolved.isBlank()) return@withContext null
        bitmapCache.get(resolved)?.let { return@withContext it }

        var conn: HttpURLConnection? = null
        try {
            conn = (URL(resolved).openConnection() as HttpURLConnection).apply {
                connectTimeout = 10_000
                readTimeout = 15_000
                val token = storage.loadToken()
                if (token.isNotBlank() && resolved.startsWith(apiOrigin)) {
                    setRequestProperty("Authorization", "Bearer $token")
                }
            }
            if (conn.responseCode !in 200..299) return@withContext null
            val bytes = conn.inputStream.use { it.readBytes() }
            val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
            var sample = 1
            while (opts.outWidth / sample > 1280 || opts.outHeight / sample > 1280) {
                sample *= 2
            }
            val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sample }
            val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)
            if (bmp != null) bitmapCache.put(resolved, bmp)
            bmp
        } catch (_: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    suspend fun exportRawJson(from: String = "", to: String = ""): String {
        val parts = mutableListOf<String>()
        if (from.isNotBlank()) parts += "from=${enc(from)}"
        if (to.isNotBlank()) parts += "to=${enc(to)}"
        val qs = if (parts.isEmpty()) "" else "?${parts.joinToString("&")}"
        return requestRaw("/data/export$qs")
    }

    suspend fun exportData(from: String = "", to: String = ""): ExportPayload =
        json.decodeFromString(exportRawJson(from, to))

    suspend fun importDataJson(rawJsonText: String): ImportResponse {
        val parsed = json.parseToJsonElement(rawJsonText).jsonObject
        val raw = requestRaw("/data/import", method = "POST", bodyJson = parsed)
        return json.decodeFromString(raw)
    }
}
