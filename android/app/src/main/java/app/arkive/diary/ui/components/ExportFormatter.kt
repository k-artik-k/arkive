package app.arkive.diary.ui.components

import app.arkive.diary.data.model.ExportPayload
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

object ExportFormatter {

    private fun JsonObject.str(key: String): String =
        this[key]?.jsonPrimitive?.let { if (it.isString) it.content else it.toString() }?.takeIf { it != "null" } ?: ""

    private fun JsonObject.bool(key: String): Boolean =
        this[key]?.jsonPrimitive?.booleanOrNull ?: false

    fun toMarkdown(payload: ExportPayload): String {
        val spacesById = payload.spaces.associateBy { it.str("id") }
        val tagsById = payload.tags.associateBy { it.str("id") }
        val tagIdsByPost = mutableMapOf<String, MutableList<String>>()
        for (el in payload.postTags) {
            val obj = runCatching { el.jsonObject }.getOrNull() ?: continue
            val pid = obj.str("post_id")
            val tid = obj.str("tag_id")
            if (pid.isNotBlank() && tid.isNotBlank()) {
                tagIdsByPost.getOrPut(pid) { mutableListOf() }.add(tid)
            }
        }

        return buildString {
            append("# arKive Diary Export\n")
            if (payload.exportedAt.isNotBlank()) {
                append("_Exported: ${payload.exportedAt}_\n")
            }
            append("\n---\n\n")

            for (post in payload.posts) {
                val id = post.str("id")
                val title = post.str("title").ifBlank { "Untitled" }
                val subtitle = post.str("subtitle")
                val date = post.str("date_tag").ifBlank { post.str("created_at").take(10) }
                val spaceName = spacesById[post.str("space_id")]?.str("name").orEmpty()
                val tagNames = tagIdsByPost[id].orEmpty().mapNotNull { tagsById[it]?.str("name")?.takeIf(String::isNotBlank) }

                append("## $title\n")
                if (subtitle.isNotBlank()) append("_${subtitle}_\n")
                val meta = buildList {
                    if (date.isNotBlank()) add("Date: $date")
                    if (spaceName.isNotBlank()) add("Space: $spaceName")
                    if (tagNames.isNotEmpty()) add("Tags: ${tagNames.joinToString(", ")}")
                    if (post.bool("is_draft")) add("Draft")
                }
                if (meta.isNotEmpty()) append("${meta.joinToString(" | ")}\n")
                append("\n")

                if (post.str("passphrase_hash").isNotBlank()) {
                    append("_Locked entry (encrypted payload preserved in JSON backup)_\n\n")
                } else {
                    val bodyMd = ComposerMarkdown.htmlToEditableMarkdown(post.str("body"))
                    val mediaCount = ComposerMarkdown.extractEmbeddedMediaTags(post.str("body")).size
                    if (bodyMd.isNotBlank()) append("$bodyMd\n\n")
                    if (mediaCount > 0) append("_[$mediaCount embedded media attachment(s)]_\n\n")
                }
                append("---\n\n")
            }
        }
    }

    fun toPrintableHtml(payload: ExportPayload): String {
        val spacesById = payload.spaces.associateBy { it.str("id") }
        val tagsById = payload.tags.associateBy { it.str("id") }
        val tagIdsByPost = mutableMapOf<String, MutableList<String>>()
        for (el in payload.postTags) {
            val obj = runCatching { el.jsonObject }.getOrNull() ?: continue
            val pid = obj.str("post_id")
            val tid = obj.str("tag_id")
            if (pid.isNotBlank() && tid.isNotBlank()) {
                tagIdsByPost.getOrPut(pid) { mutableListOf() }.add(tid)
            }
        }

        val cards = payload.posts.joinToString("\n") { post ->
            val id = post.str("id")
            val title = ComposerMarkdown.escapeHtml(post.str("title").ifBlank { "Untitled" })
            val subtitle = ComposerMarkdown.escapeHtml(post.str("subtitle"))
            val date = ComposerMarkdown.escapeHtml(post.str("date_tag").ifBlank { post.str("created_at").take(10) })
            val spaceName = ComposerMarkdown.escapeHtml(spacesById[post.str("space_id")]?.str("name").orEmpty())
            val tagNames = tagIdsByPost[id].orEmpty()
                .mapNotNull { tagsById[it]?.str("name")?.takeIf(String::isNotBlank) }
                .joinToString(", ")

            val bodyBlock = if (post.str("passphrase_hash").isNotBlank()) {
                "<p><em>Locked entry (encrypted)</em></p>"
            } else {
                val safeMd = ComposerMarkdown.htmlToEditableMarkdown(post.str("body"))
                ComposerMarkdown.markdownLinesToSafeHtml(safeMd).ifBlank { "<p><em>No text content</em></p>" }
            }

            """
            <article class="entry">
              <h2>$title</h2>
              ${if (subtitle.isNotBlank()) "<p class=\"sub\">$subtitle</p>" else ""}
              <div class="meta">$date${if (spaceName.isNotBlank()) " · $spaceName" else ""}${if (tagNames.isNotBlank()) " · ${ComposerMarkdown.escapeHtml(tagNames)}" else ""}</div>
              <div class="body">$bodyBlock</div>
            </article>
            """.trimIndent()
        }

        return """
            <!doctype html>
            <html lang="en">
            <head>
              <meta charset="utf-8" />
              <title>arKive Export</title>
              <style>
                body { font-family: Georgia, serif; max-width: 720px; margin: 36px auto; padding: 0 20px; color: #1a1916; background: #faf8f4; line-height: 1.65; }
                header { border-bottom: 1px solid #ddd6ca; padding-bottom: 14px; margin-bottom: 28px; }
                h1 { margin: 0; font-size: 26px; }
                .exported { color: #756e64; font-family: sans-serif; font-size: 13px; margin-top: 4px; }
                .entry { margin-bottom: 30px; padding-bottom: 22px; border-bottom: 1px solid #e7e1d7; page-break-inside: avoid; }
                .entry h2 { margin: 0 0 4px 0; font-size: 20px; }
                .sub { margin: 0 0 6px 0; color: #5b554c; font-style: italic; }
                .meta { font-family: sans-serif; font-size: 12px; color: #837b70; margin-bottom: 12px; }
                .body p { margin: 0 0 10px 0; }
                blockquote { margin: 10px 0; padding-left: 14px; border-left: 3px solid #b94d3f; color: #4e4941; }
                @media print { body { background: #fff; margin: 0; } }
              </style>
            </head>
            <body>
              <header>
                <h1>arKive Diary Export</h1>
                <div class="exported">Exported ${ComposerMarkdown.escapeHtml(payload.exportedAt)} · ${payload.posts.size} entry(s)</div>
              </header>
              $cards
            </body>
            </html>
        """.trimIndent()
    }
}
