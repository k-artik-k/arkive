import { apiExportData, apiImportData } from '../api';
import { formatLocalDateTag } from './dateHelpers';
import { sanitizeHTML, sanitizeText, stripHTML } from './sanitize';

function getMonthBounds(ym) {
  const match = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  if (month < 1 || month > 12) return null;
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: `${match[1]}-${match[2]}-01`,
    end: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function resolveExportRange(rangeType, options = {}) {
  const now = new Date();
  const today = formatLocalDateTag(now);

  switch (rangeType) {
    case 'week': {
      const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      return { from: formatLocalDateTag(startDate), to: today, label: `week-${today}` };
    }
    case 'last30': {
      const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      return { from: formatLocalDateTag(startDate), to: today, label: `30days-${today}` };
    }
    case 'single-month': {
      const bounds = getMonthBounds(options.month);
      if (!bounds) throw new Error('Choose a valid month.');
      return { from: bounds.start, to: bounds.end, label: options.month };
    }
    case 'month-range': {
      const startBounds = getMonthBounds(options.fromMonth);
      const endBounds = getMonthBounds(options.toMonth);
      if (!startBounds || !endBounds) throw new Error('Choose valid start and end months.');
      if (startBounds.start > endBounds.end) {
        throw new Error('Start month must be before or equal to end month.');
      }
      return {
        from: startBounds.start,
        to: endBounds.end,
        label: `${options.fromMonth}_to_${options.toMonth}`,
      };
    }
    case 'year': {
      const year = String(options.year || '').trim();
      if (!/^\d{4}$/.test(year)) throw new Error('Enter a valid 4-digit year.');
      return { from: `${year}-01-01`, to: `${year}-12-31`, label: year };
    }
    case 'custom': {
      const from = String(options.from || '').trim();
      const to = String(options.to || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
        throw new Error('Select valid start and end dates.');
      }
      if (from > to) {
        throw new Error('Start date must be on or before end date.');
      }
      return { from, to, label: `${from}_to_${to}` };
    }
    case 'all':
    default:
      return { from: '', to: '', label: `all-${today}` };
  }
}

export async function exportAllData({ from = '', to = '', label = '' } = {}) {
  const exportData = await apiExportData({ from, to });

  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `arkive-export-${label || new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  return { count: Array.isArray(exportData.posts) ? exportData.posts.length : 0 };
}

function htmlToPlainMarkdown(html) {
  if (!html) return '';
  const container = document.createElement('div');
  container.innerHTML = sanitizeHTML(html);

  function walk(node) {
    if (node.nodeType === 3) return node.textContent || '';
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    const childrenText = [...node.childNodes].map(walk).join('');
    switch (tag) {
      case 'h1': return `# ${childrenText.trim()}\n\n`;
      case 'h2': return `## ${childrenText.trim()}\n\n`;
      case 'h3': return `### ${childrenText.trim()}\n\n`;
      case 'p': return `${childrenText.trim()}\n\n`;
      case 'br': return '\n';
      case 'strong':
      case 'b': return `**${childrenText}**`;
      case 'em':
      case 'i': return `*${childrenText}*`;
      case 'u': return childrenText;
      case 's':
      case 'del': return `~~${childrenText}~~`;
      case 'code': return node.parentElement?.tagName.toLowerCase() === 'pre' ? childrenText : `\`${childrenText}\``;
      case 'pre': return `\n\`\`\`\n${childrenText.trim()}\n\`\`\`\n\n`;
      case 'blockquote': return `> ${childrenText.trim().replace(/\n/g, '\n> ')}\n\n`;
      case 'hr': return '\n---\n\n';
      case 'a': return `[${childrenText}](${node.getAttribute('href') || ''})`;
      case 'img': return `![${node.getAttribute('alt') || 'image'}](${node.getAttribute('src') || ''})\n\n`;
      case 'audio': return `[Voice memo](${node.getAttribute('src') || ''})\n\n`;
      case 'li': {
        if (node.getAttribute('data-type') === 'taskItem') {
          const checked = node.getAttribute('data-checked') === 'true' ? 'x' : ' ';
          return `- [${checked}] ${childrenText.trim()}\n`;
        }
        return `- ${childrenText.trim()}\n`;
      }
      case 'ul':
      case 'ol': return `${childrenText}\n`;
      default: return childrenText;
    }
  }

  return walk(container).replace(/\n{3,}/g, '\n\n').trim();
}

function buildLookupMaps(exportData) {
  const spaceMap = new Map((exportData.spaces || []).map((s) => [s.id, s]));
  const tagMap = new Map((exportData.tags || []).map((t) => [t.id, t]));
  const tagsByPost = new Map();
  for (const pt of exportData.post_tags || []) {
    const tag = tagMap.get(pt.tag_id);
    if (!tag) continue;
    if (!tagsByPost.has(pt.post_id)) tagsByPost.set(pt.post_id, []);
    tagsByPost.get(pt.post_id).push(tag);
  }
  return { spaceMap, tagsByPost };
}

export async function exportMarkdownData({ from = '', to = '', label = '' } = {}) {
  const exportData = await apiExportData({ from, to });
  const posts = exportData.posts || [];
  const { spaceMap, tagsByPost } = buildLookupMaps(exportData);
  const lines = [
    `# arKive Diary Export`,
    `Exported: ${new Date(exportData.exported_at || Date.now()).toLocaleString()}`,
    `Entries: ${posts.length}`,
    '',
    '---',
    '',
  ];

  for (const p of posts) {
    const dateStr = p.date_tag || (p.created_at || '').slice(0, 10);
    const space = p.space_id ? spaceMap.get(p.space_id) : null;
    const tags = (tagsByPost.get(p.id) || []).map((t) => `#${t.name}`).join(' ');
    lines.push(`## ${p.title || 'Untitled'}`);
    if (p.subtitle) lines.push(`*${p.subtitle}*`);
    const meta = [dateStr];
    if (p.mood) meta.push(`Mood: ${p.mood}`);
    if (space) meta.push(`Space: ${space.name}`);
    if (tags) meta.push(`Tags: ${tags}`);
    lines.push(meta.filter(Boolean).join(' · '));
    lines.push('');

    if (p.passphrase_hash) {
      lines.push('_[Locked with passphrase — decrypt inside arKive before exporting plaintext]_');
    } else if (p.unlock_at && p.unlock_at > new Date().toISOString()) {
      lines.push(`_[Time-locked letter — unlocks on ${new Date(p.unlock_at).toLocaleString()}]_`);
    } else if (p.is_markdown) {
      lines.push(p.body || '');
    } else {
      lines.push(htmlToPlainMarkdown(p.body || ''));
    }
    lines.push('\n---\n');
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `arkive-notes-${label || new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(url);
  return { count: posts.length };
}

export async function exportPrintableHtml({ from = '', to = '', label = '' } = {}) {
  const exportData = await apiExportData({ from, to });
  const posts = exportData.posts || [];
  const { spaceMap, tagsByPost } = buildLookupMaps(exportData);

  const articleHtml = posts
    .map((p) => {
      const dateStr = p.date_tag || (p.created_at || '').slice(0, 10);
      const space = p.space_id ? spaceMap.get(p.space_id) : null;
      const tags = (tagsByPost.get(p.id) || []).map((t) => `#${sanitizeText(t.name)}`).join(' ');
      const meta = [dateStr, p.mood ? `Mood: ${p.mood}` : '', space ? `Space: ${space.name}` : '', tags]
        .filter(Boolean)
        .map(sanitizeText)
        .join(' · ');

      let bodyHtml;
      if (p.passphrase_hash) {
        bodyHtml = '<p><em>[Locked entry — encrypted]</em></p>';
      } else if (p.unlock_at && p.unlock_at > new Date().toISOString()) {
        bodyHtml = `<p><em>[Time-locked letter until ${sanitizeText(new Date(p.unlock_at).toLocaleString())}]</em></p>`;
      } else if (p.is_markdown) {
        bodyHtml = `<pre style="white-space:pre-wrap;font-family:inherit">${sanitizeText(p.body || '')}</pre>`;
      } else {
        bodyHtml = sanitizeHTML(p.body || '');
      }

      return `
        <article class="entry">
          <h2>${sanitizeText(p.title || 'Untitled')}</h2>
          ${p.subtitle ? `<p class="subtitle">${sanitizeText(p.subtitle)}</p>` : ''}
          <div class="meta">${meta}</div>
          <div class="content">${bodyHtml}</div>
        </article>
      `;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>arKive Export — ${sanitizeText(label || 'Diary')}</title>
  <style>
    body { font-family: Georgia, serif; max-width: 760px; margin: 40px auto; padding: 0 20px; color: #1a1a1a; line-height: 1.65; }
    header { border-bottom: 2px solid #222; padding-bottom: 14px; margin-bottom: 32px; }
    header h1 { margin: 0 0 6px; font-size: 26px; }
    header p { margin: 0; color: #555; font-size: 13px; }
    .entry { margin-bottom: 36px; padding-bottom: 24px; border-bottom: 1px solid #ddd; page-break-inside: avoid; }
    .entry h2 { margin: 0 0 4px; font-size: 21px; }
    .subtitle { margin: 0 0 6px; color: #555; font-style: italic; }
    .meta { font-family: sans-serif; font-size: 12px; color: #666; margin-bottom: 12px; }
    .content img { max-width: 100%; height: auto; border-radius: 4px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <header>
    <h1>arKive Diary Export</h1>
    <p>Exported on ${sanitizeText(new Date(exportData.exported_at || Date.now()).toLocaleString())} · ${posts.length} entries</p>
  </header>
  ${articleHtml || '<p>No entries matched this date range.</p>'}
  <script>
    if (typeof stripHTML !== 'function') { /* print ready */ }
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (win) {
    win.addEventListener('load', () => {
      try {
        win.print();
      } catch {
        // user can print manually
      }
    });
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = `arkive-printable-${label || new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return { count: posts.length };
}

export async function importData(jsonFile) {
  const text = await jsonFile.text();
  const data = JSON.parse(text);
  if (!data || !data.version) {
    throw new Error('Invalid export file');
  }
  return apiImportData(data);
}

export { stripHTML };
