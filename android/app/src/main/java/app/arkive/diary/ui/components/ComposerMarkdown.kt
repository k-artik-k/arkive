package app.arkive.diary.ui.components

/**
 * Pure Kotlin bidirectional formatter between lightweight diary Markdown
 * (headings, bullet lists, TipTap-compatible checklists, quotes, bold, italic, links, wikilinks)
 * and safe sanitized HTML matching the web TipTap editor.
 */
object ComposerMarkdown {

    fun escapeHtml(raw: String): String = buildString(raw.length + 16) {
        for (ch in raw) {
            when (ch) {
                '&' -> append("&amp;")
                '<' -> append("&lt;")
                '>' -> append("&gt;")
                '"' -> append("&quot;")
                '\'' -> append("&#39;")
                else -> append(ch)
            }
        }
    }

    fun decodeBasicEntities(raw: String): String = raw
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")

    private fun isSafeHref(url: String): Boolean {
        val lower = url.trim().lowercase()
        return lower.startsWith("https://") ||
            lower.startsWith("http://") ||
            lower.startsWith("mailto:") ||
            lower.startsWith("/post/")
    }

    fun formatInlineToHtml(rawText: String): String {
        var s = escapeHtml(rawText)

        // [[Title|postId]] -> internal entry link matching TipTap web format
        s = Regex("""\[\[([^\]|\n]+)\|([A-Za-z0-9_-]{4,80})]]""").replace(s) { m ->
            val title = m.groupValues[1].trim().ifBlank { "Untitled" }
            val id = m.groupValues[2].trim()
            """<a href="/post/$id">[[$title]]</a>"""
        }

        // [label](url) -> clickable link
        s = Regex("""\[([^\]\n]+)]\(([^)\s]+)\)""").replace(s) { m ->
            val label = m.groupValues[1]
            val href = decodeBasicEntities(m.groupValues[2])
            if (isSafeHref(href)) {
                """<a href="${escapeHtml(href)}">$label</a>"""
            } else {
                m.value
            }
        }

        // **bold** and *italic*
        s = Regex("""\*\*([^\n*](?:[^\n]*?[^\n*])?)\*\*""").replace(s) { m ->
            "<strong>${m.groupValues[1]}</strong>"
        }
        s = Regex("""\*([^\n*](?:[^\n]*?[^\n*])?)\*""").replace(s) { m ->
            "<em>${m.groupValues[1]}</em>"
        }
        return s
    }

    fun markdownLinesToSafeHtml(markdownText: String, extraMediaHtmlTags: List<String> = emptyList()): String {
        val lines = markdownText.replace("\r\n", "\n").split("\n")
        val out = mutableListOf<String>()
        var i = 0
        while (i < lines.size) {
            val trimmed = lines[i].trimEnd()
            if (trimmed.isBlank()) {
                i++
                continue
            }

            if (trimmed.startsWith("- [ ] ") || trimmed.startsWith("- [x] ") || trimmed.startsWith("- [X] ")) {
                val items = StringBuilder()
                while (i < lines.size) {
                    val l = lines[i].trimEnd()
                    val checked = when {
                        l.startsWith("- [x] ") || l.startsWith("- [X] ") -> true
                        l.startsWith("- [ ] ") -> false
                        else -> break
                    }
                    val content = l.drop(6).trim()
                    val checkedAttr = if (checked) "true" else "false"
                    val inputAttr = if (checked) """ checked="checked"""" else ""
                    items.append(
                        """<li data-type="taskItem" data-checked="$checkedAttr"><label><input type="checkbox"$inputAttr /><span></span></label><div><p>${formatInlineToHtml(content)}</p></div></li>""",
                    )
                    i++
                }
                out += """<ul data-type="taskList">$items</ul>"""
                continue
            }

            if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
                val items = StringBuilder()
                while (i < lines.size) {
                    val l = lines[i].trimEnd()
                    if (!l.startsWith("- ") && !l.startsWith("* ")) break
                    if (l.startsWith("- [ ] ") || l.startsWith("- [x] ") || l.startsWith("- [X] ")) break
                    items.append("<li><p>${formatInlineToHtml(l.drop(2).trim())}</p></li>")
                    i++
                }
                out += "<ul>$items</ul>"
                continue
            }

            when {
                trimmed.startsWith("### ") -> out += "<h3>${formatInlineToHtml(trimmed.removePrefix("### ").trim())}</h3>"
                trimmed.startsWith("## ") -> out += "<h2>${formatInlineToHtml(trimmed.removePrefix("## ").trim())}</h2>"
                trimmed.startsWith("# ") -> out += "<h1>${formatInlineToHtml(trimmed.removePrefix("# ").trim())}</h1>"
                trimmed.startsWith("> ") -> out += "<blockquote><p>${formatInlineToHtml(trimmed.removePrefix("> ").trim())}</p></blockquote>"
                trimmed == "---" -> out += "<hr />"
                else -> out += "<p>${formatInlineToHtml(trimmed)}</p>"
            }
            i++
        }

        val combined = out + extraMediaHtmlTags.filter { it.isNotBlank() }
        return combined.joinToString("\n")
    }

    fun htmlToEditableMarkdown(rawHtml: String): String {
        if (rawHtml.isBlank()) return ""
        var s = rawHtml
            .replace(Regex("""<img[^>]*>""", RegexOption.IGNORE_CASE), "")
            .replace(Regex("""<audio[^>]*>.*?</audio>""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL)), "")

        // Wikilink <a href="/post/ID">[[Title]]</a> -> [[Title|ID]]
        s = Regex("""<a[^>]+href=["']/post/([A-Za-z0-9_-]+)["'][^>]*>\s*\[\[(.*?)]]\s*</a>""", RegexOption.IGNORE_CASE)
            .replace(s) { m ->
                "[[${decodeBasicEntities(m.groupValues[2].trim())}|${m.groupValues[1].trim()}]]"
            }

        // Standard links <a href="...">text</a>
        s = Regex("""<a[^>]+href=["']([^"']+)["'][^>]*>(.*?)</a>""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
            .replace(s) { m ->
                "[${decodeBasicEntities(m.groupValues[2])}](${decodeBasicEntities(m.groupValues[1])})"
            }

        // Inline strong/em
        s = Regex("""<(strong|b)\b[^>]*>(.*?)</\1>""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
            .replace(s) { "**${it.groupValues[2]}**" }
        s = Regex("""<(em|i)\b[^>]*>(.*?)</\1>""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
            .replace(s) { "*${it.groupValues[2]}*" }

        // Task list items
        s = Regex(
            """<li[^>]*data-type=["']taskItem["'][^>]*data-checked=["'](true|false)["'][^>]*>(.*?)</li>""",
            setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL),
        ).replace(s) { m ->
            val mark = if (m.groupValues[1].equals("true", ignoreCase = true)) "x" else " "
            val inner = m.groupValues[2].replace(Regex("<[^>]+>"), "").trim()
            "- [$mark] $inner\n"
        }

        // Bullet list items & headings & blockquotes & paragraphs
        s = Regex("""<li\b[^>]*>(.*?)</li>""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
            .replace(s) { "- ${it.groupValues[1].replace(Regex("<[^>]+>"), "").trim()}\n" }
        s = Regex("""<h3\b[^>]*>(.*?)</h3>""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
            .replace(s) { "### ${it.groupValues[1].replace(Regex("<[^>]+>"), "").trim()}\n" }
        s = Regex("""<h2\b[^>]*>(.*?)</h2>""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
            .replace(s) { "## ${it.groupValues[1].replace(Regex("<[^>]+>"), "").trim()}\n" }
        s = Regex("""<h1\b[^>]*>(.*?)</h1>""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
            .replace(s) { "# ${it.groupValues[1].replace(Regex("<[^>]+>"), "").trim()}\n" }
        s = Regex("""<blockquote\b[^>]*>(.*?)</blockquote>""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
            .replace(s) { "> ${it.groupValues[1].replace(Regex("<[^>]+>"), "").trim()}\n" }
        s = s.replace(Regex("""<br\s*/?>""", RegexOption.IGNORE_CASE), "\n")
        s = s.replace(Regex("""</p>""", RegexOption.IGNORE_CASE), "\n")
        s = s.replace(Regex("""<hr\s*/?>""", RegexOption.IGNORE_CASE), "---\n")
        s = s.replace(Regex("""<[^>]+>"""), "")
        return decodeBasicEntities(s)
            .replace(Regex("""\n{3,}"""), "\n\n")
            .trim()
    }

    fun extractEmbeddedMediaTags(rawHtml: String): List<String> {
        if (rawHtml.isBlank()) return emptyList()
        val rx = Regex(
            """(<img\b[^>]+src=["'][^"']+["'][^>]*>|<audio\b[^>]+src=["'][^"']+["'][^>]*>.*?</audio>)""",
            setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL),
        )
        return rx.findAll(rawHtml).map { it.value }.toList()
    }
}
