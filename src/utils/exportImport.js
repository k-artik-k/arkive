import { apiExportData, apiImportData } from '../api';
import { formatLocalDateTag } from './dateHelpers';
import { sanitizeHTML, sanitizeText, stripHTML } from './sanitize';
import { suggestEntryMeta } from './suggestions';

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
    const dateStr = p.date_tag || String(p.published_at || p.created_at || '').slice(0, 10);
    const space = p.space_id ? spaceMap.get(p.space_id) : null;
    const tags = (tagsByPost.get(p.id) || []).map((t) => `#${t.name}`).join(' ');
    lines.push(`## ${p.title || 'Untitled'}`);
    if (p.subtitle) lines.push(`*${p.subtitle}*`);
    const meta = [dateStr];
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
      const dateStr = p.date_tag || String(p.published_at || p.created_at || '').slice(0, 10);
      const space = p.space_id ? spaceMap.get(p.space_id) : null;
      const tags = (tagsByPost.get(p.id) || []).map((t) => `#${sanitizeText(t.name)}`).join(' ');
      const meta = [dateStr, space ? `Space: ${space.name}` : '', tags]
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

const IMPORT_MONTHS = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, october: 10, oct: 10, november: 11, nov: 11,
  december: 12, dec: 12,
};

function isValidCalendarDate(y, m, d) {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function parseImportDateToken(token) {
  const cleaned = String(token || '').trim().replace(/^#{1,6}\s*/, '').replace(/[.,:-]+$/, '').trim();
  if (!cleaned || cleaned.length > 42) return null;
  const p2 = (n) => String(n).padStart(2, '0');

  let m = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m && isValidCalendarDate(+m[1], +m[2], +m[3])) {
    return { dateTag: `${m[1]}-${p2(m[2])}-${p2(m[3])}`, label: cleaned };
  }
  m = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m && isValidCalendarDate(+m[3], +m[2], +m[1])) {
    return { dateTag: `${m[3]}-${p2(m[2])}-${p2(m[1])}`, label: cleaned };
  }
  m = cleaned.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(\d{4})$/i);
  if (m && IMPORT_MONTHS[m[2].toLowerCase()] && isValidCalendarDate(+m[3], IMPORT_MONTHS[m[2].toLowerCase()], +m[1])) {
    return { dateTag: `${m[3]}-${p2(IMPORT_MONTHS[m[2].toLowerCase()])}-${p2(m[1])}`, label: cleaned };
  }
  m = cleaned.match(/^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i);
  if (m && IMPORT_MONTHS[m[1].toLowerCase()] && isValidCalendarDate(+m[3], IMPORT_MONTHS[m[1].toLowerCase()], +m[2])) {
    return { dateTag: `${m[3]}-${p2(IMPORT_MONTHS[m[1].toLowerCase()])}-${p2(m[2])}`, label: cleaned };
  }
  return null;
}

function parseImportDateHeader(rawLine) {
  const line = String(rawLine || '').trim().replace(/^#{1,6}\s*/, '').trim();
  if (!line || line.length > 160) return null;
  const direct = parseImportDateToken(line);
  if (direct) return { ...direct, inlineTitle: '', inlineSubtitle: '' };
  const split = line.match(/^([^|—–]+?)\s*(?:\||—|–|\s-\s)\s*(.+)$/);
  if (split) {
    const hit = parseImportDateToken(split[1]);
    if (hit) {
      const segs = split[2].split('|').map((s) => s.trim()).filter(Boolean);
      return { ...hit, inlineTitle: segs[0] || '', inlineSubtitle: segs.slice(1).join(' · ') };
    }
  }
  return null;
}

function markdownLinesToHtml(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const html = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    html.push(`<p>${sanitizeText(trimmed)}</p>`);
  }
  return sanitizeHTML(html.join('\n') || '<p></p>');
}

function applyTargetSpaceOverride(data, { targetSpaceName = '', forcePrivate = false } = {}) {
  const posts = Array.isArray(data?.posts) ? data.posts : [];
  if (forcePrivate) {
    return {
      ...data,
      spaces: [],
      posts: posts.map((p) => ({ ...p, space_id: null })),
    };
  }
  const cleanName = String(targetSpaceName || '').trim();
  if (!cleanName) return data;
  const targetId = 'import_target_space';
  return {
    ...data,
    spaces: [
      {
        id: targetId,
        name: cleanName,
        icon: '',
        show_in_menu: true,
        created_at: new Date().toISOString(),
      },
    ],
    posts: posts.map((p) => ({ ...p, space_id: targetId })),
  };
}

export async function importData(jsonFile, options = {}) {
  const text = await jsonFile.text();
  const data = JSON.parse(text);
  if (!data || !data.version) {
    throw new Error('Invalid export file');
  }
  return apiImportData(applyTargetSpaceOverride(data, options));
}

export function buildImportPayloadFromMarkdown(rawMarkdown, { targetSpaceName = '', forcePrivate = false } = {}) {
  const lines = String(rawMarkdown || '').replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  let current = null;

  for (const line of lines) {
    const hit = parseImportDateHeader(line);
    if (hit) {
      if (current) sections.push(current);
      current = {
        dateTag: hit.dateTag,
        label: hit.label,
        inlineTitle: hit.inlineTitle,
        inlineSubtitle: hit.inlineSubtitle,
        bodyLines: [],
      };
    } else if (current) {
      current.bodyLines.push(line);
    } else if (line.trim()) {
      current = {
        dateTag: formatLocalDateTag(new Date()),
        label: formatLocalDateTag(new Date()),
        inlineTitle: '',
        inlineSubtitle: '',
        bodyLines: [line],
      };
    }
  }
  if (current) sections.push(current);

  const posts = sections.map((sec, idx) => {
    const work = sec.bodyLines.slice();
    let title = sec.inlineTitle || '';
    let subtitle = sec.inlineSubtitle || '';
    while (work.length && !work[0].trim()) work.shift();
    if (!title && work.length && /^(?:#\s+|Title:\s*)/i.test(work[0].trim())) {
      title = work.shift().trim().replace(/^(?:#\s+|Title:\s*)/i, '').trim();
    }
    while (work.length && !work[0].trim()) work.shift();
    if (!subtitle && work.length && /^(?:##\s+|Subtitle:\s*)/i.test(work[0].trim())) {
      subtitle = work.shift().trim().replace(/^(?:##\s+|Subtitle:\s*)/i, '').trim();
    }
    const bodyText = work.join('\n').trim();
    if (!title || !subtitle) {
      const suggested = suggestEntryMeta({ body: bodyText, title, subtitle });
      if (!title) title = suggested.titles[0]?.text || sec.label;
      if (!subtitle) subtitle = suggested.subtitles[0]?.text || '';
    }
    const localTs = new Date(`${sec.dateTag}T22:00:00`);
    const createdAt = Number.isNaN(localTs.getTime()) ? new Date().toISOString() : localTs.toISOString();
    return {
      id: `md_import_${idx + 1}_${sec.dateTag}`,
      title: title || sec.label,
      subtitle: subtitle || '',
      body: markdownLinesToHtml(bodyText),
      is_markdown: false,
      is_draft: false,
      is_pinned: false,
      date_tag: sec.dateTag,
      space_id: null,
      created_at: createdAt,
      updated_at: createdAt,
    };
  });

  const payload = {
    version: 2,
    exported_at: new Date().toISOString(),
    tags: [],
    spaces: [],
    posts,
    post_tags: [],
  };

  return applyTargetSpaceOverride(payload, { targetSpaceName, forcePrivate });
}

export async function importMarkdownDiary(mdFile, options = {}) {
  const text = await mdFile.text();
  const payload = buildImportPayloadFromMarkdown(text, options);
  if (!payload.posts.length) {
    throw new Error('No diary entries found in this Markdown file.');
  }
  return apiImportData(payload);
}

export { stripHTML };
