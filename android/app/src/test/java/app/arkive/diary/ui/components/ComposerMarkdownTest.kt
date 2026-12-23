package app.arkive.diary.ui.components

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ComposerMarkdownTest {

    @Test
    fun markdownToSafeHtmlConvertsHeadingsListsChecklistsAndLinks() {
        val md = """
            ## Quiet Evening
            - First thought
            - [ ] Unchecked item
            - [x] Done item
            > Stay patient **always** and *breathe*.
            See [[Morning Walk|post_123]] and [Docs](https://example.com)
        """.trimIndent()

        val html = ComposerMarkdown.markdownLinesToSafeHtml(
            md,
            listOf("""<p><audio src="/api/images/serve/a.m4a" controls></audio></p>"""),
        )

        assertTrue(html.contains("<h2>Quiet Evening</h2>"))
        assertTrue(html.contains("<ul><li><p>First thought</p></li></ul>"))
        assertTrue(html.contains("""data-type="taskList""""))
        assertTrue(html.contains("""data-checked="false""""))
        assertTrue(html.contains("""data-checked="true""""))
        assertTrue(html.contains("<blockquote><p>Stay patient <strong>always</strong> and <em>breathe</em>.</p></blockquote>"))
        assertTrue(html.contains("""<a href="/post/post_123">[[Morning Walk]]</a>"""))
        assertTrue(html.contains("""<a href="https://example.com">Docs</a>"""))
        assertTrue(html.contains("""<audio src="/api/images/serve/a.m4a" controls></audio>"""))
    }

    @Test
    fun markdownEscapesUnsafeScriptsAndBlocksJavascriptUrls() {
        val md = """<script>alert(1)</script> [click](javascript:alert(1))"""
        val html = ComposerMarkdown.markdownLinesToSafeHtml(md)
        assertFalse(html.contains("<script>"))
        assertTrue(html.contains("&lt;script&gt;alert(1)&lt;/script&gt;"))
        assertFalse(html.contains("href=\"javascript:"))
    }

    @Test
    fun roundTripPreservesMediaTagsSeparatelyAndRestoresMarkdown() {
        val html = """
            <h2>Daily Note</h2>
            <p>Hello <strong>world</strong> and <a href="/post/abc99">[[Yesterday]]</a></p>
            <ul data-type="taskList"><li data-type="taskItem" data-checked="true"><div><p>Shipped</p></div></li></ul>
            <p><img src="/api/images/serve/p1.jpg" /></p>
            <p><audio src="/api/images/serve/v1.m4a" controls></audio></p>
        """.trimIndent()

        val media = ComposerMarkdown.extractEmbeddedMediaTags(html)
        assertEquals(2, media.size)

        val md = ComposerMarkdown.htmlToEditableMarkdown(html)
        assertTrue(md.contains("## Daily Note"))
        assertTrue(md.contains("**world**"))
        assertTrue(md.contains("[[Yesterday|abc99]]"))
        assertTrue(md.contains("- [x] Shipped"))
        assertFalse(md.contains("<img"))
        assertFalse(md.contains("<audio"))
    }
}
