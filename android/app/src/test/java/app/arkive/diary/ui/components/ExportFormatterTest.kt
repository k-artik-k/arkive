package app.arkive.diary.ui.components

import app.arkive.diary.data.model.ExportPayload
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertTrue
import org.junit.Test

class ExportFormatterTest {

    @Test
    fun convertsExportPayloadToMarkdownAndPrintableHtmlSafely() {
        val payload = ExportPayload(
            version = 2,
            exportedAt = "2026-12-23T10:00:00Z",
            spaces = listOf(buildJsonObject {
                put("id", "sp1")
                put("name", "Personal Log")
            }),
            tags = listOf(buildJsonObject {
                put("id", "tg1")
                put("name", "calm")
            }),
            posts = listOf(
                buildJsonObject {
                    put("id", "p1")
                    put("title", "Winter Evening")
                    put("subtitle", "Rain outside")
                    put("body", "<p>Tea &amp; quiet <strong>thoughts</strong>.</p>")
                    put("date_tag", "2026-12-23")
                    put("space_id", "sp1")
                },
                buildJsonObject {
                    put("id", "p2")
                    put("title", "Vault Entry")
                    put("passphrase_hash", "v2:secret")
                    put("body", "")
                    put("date_tag", "2026-12-22")
                },
            ),
            postTags = buildJsonArray {
                add(buildJsonObject {
                    put("post_id", "p1")
                    put("tag_id", "tg1")
                })
            },
        )

        val md = ExportFormatter.toMarkdown(payload)
        assertTrue(md.contains("## Winter Evening"))
        assertTrue(md.contains("Space: Personal Log"))
        assertTrue(md.contains("Tags: calm"))
        assertTrue(md.contains("**thoughts**"))
        assertTrue(md.contains("Locked entry"))

        val html = ExportFormatter.toPrintableHtml(payload)
        assertTrue(html.contains("arKive Diary Export"))
        assertTrue(html.contains("<h2>Winter Evening</h2>"))
        assertTrue(html.contains("Personal Log"))
        assertTrue(html.contains("Locked entry"))
    }
}
