const MONTH_NAME_MAP = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

const VALID_FIELDS = new Set(['title', 'subtitle', 'body', 'tag', 'mood', 'date', 'space', 'has']);
const MAX_REGEX_LENGTH = 120;
const UNSAFE_NESTED_QUANTIFIER_RE = /\((?:[^()\\]|\\.)*(?:[+*]|\{\d+,?\d*\})(?:[^()\\]|\\.)*\)(?:[+*?]|\{\d+)/;

export class SearchSyntaxError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SearchSyntaxError';
    this.code = 'INVALID_SEARCH_SYNTAX';
  }
}

export function extractDateSearchPatterns(rawSearch) {
  const s = (rawSearch || '').trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ');
  if (!s) return [];
  const patterns = new Set();

  const isoFull = s.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoFull) {
    patterns.add(`${isoFull[1]}-${isoFull[2].padStart(2, '0')}-${isoFull[3].padStart(2, '0')}`);
  }
  const isoYM = s.match(/\b(\d{4})[-/](\d{1,2})\b/);
  if (isoYM) {
    patterns.add(`${isoYM[1]}-${isoYM[2].padStart(2, '0')}`);
  }

  const dmy = s.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/);
  if (dmy) {
    const a = parseInt(dmy[1], 10);
    const b = parseInt(dmy[2], 10);
    const yyyy = dmy[3];
    if (a >= 1 && a <= 31 && b >= 1 && b <= 12) {
      patterns.add(`${yyyy}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`);
    }
    if (b >= 1 && b <= 31 && a >= 1 && a <= 12) {
      patterns.add(`${yyyy}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`);
    }
  }

  const dmNoYear = s.match(/^\s*(\d{1,2})[-/](\d{1,2})\s*$/);
  if (dmNoYear) {
    const a = parseInt(dmNoYear[1], 10);
    const b = parseInt(dmNoYear[2], 10);
    if (a >= 1 && a <= 31 && b >= 1 && b <= 12) {
      patterns.add(`-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`);
    }
    if (b >= 1 && b <= 31 && a >= 1 && a <= 12) {
      patterns.add(`-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`);
    }
  }

  const monthNamesPattern = Object.keys(MONTH_NAME_MAP).join('|');
  const dayMonthYear = s.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNamesPattern})\\s+(\\d{4})\\b`));
  if (dayMonthYear) {
    const day = dayMonthYear[1].padStart(2, '0');
    const month = MONTH_NAME_MAP[dayMonthYear[2]];
    patterns.add(`${dayMonthYear[3]}-${month}-${day}`);
  }
  const monthDayYear = s.match(new RegExp(`\\b(${monthNamesPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s+(\\d{4})\\b`));
  if (monthDayYear) {
    const month = MONTH_NAME_MAP[monthDayYear[1]];
    const day = monthDayYear[2].padStart(2, '0');
    patterns.add(`${monthDayYear[3]}-${month}-${day}`);
  }
  const dayMonth = s.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNamesPattern})\\b`));
  if (dayMonth && !dayMonthYear) {
    const day = dayMonth[1].padStart(2, '0');
    const month = MONTH_NAME_MAP[dayMonth[2]];
    patterns.add(`-${month}-${day}`);
  }
  const monthDay = s.match(new RegExp(`\\b(${monthNamesPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`));
  if (monthDay && !monthDayYear) {
    const month = MONTH_NAME_MAP[monthDay[1]];
    const day = monthDay[2].padStart(2, '0');
    patterns.add(`-${month}-${day}`);
  }
  const monthYear = s.match(new RegExp(`\\b(${monthNamesPattern})\\s+(\\d{4})\\b`));
  if (monthYear) {
    const month = MONTH_NAME_MAP[monthYear[1]];
    patterns.add(`${monthYear[2]}-${month}`);
  }
  const yearMonth = s.match(new RegExp(`\\b(\\d{4})\\s+(${monthNamesPattern})\\b`));
  if (yearMonth) {
    const month = MONTH_NAME_MAP[yearMonth[2]];
    patterns.add(`${yearMonth[1]}-${month}`);
  }
  const monthOnly = s.match(new RegExp(`^(${monthNamesPattern})$`));
  if (monthOnly) {
    patterns.add(`-${MONTH_NAME_MAP[monthOnly[1]]}-`);
  }

  return [...patterns];
}

function compileSafeRegex(pattern, rawFlags) {
  if (!pattern) {
    throw new SearchSyntaxError('Regular expression pattern cannot be empty.');
  }
  if (pattern.length > MAX_REGEX_LENGTH) {
    throw new SearchSyntaxError(`Regular expression is too long (max ${MAX_REGEX_LENGTH} chars).`);
  }
  if (UNSAFE_NESTED_QUANTIFIER_RE.test(pattern)) {
    throw new SearchSyntaxError('Regular expression contains nested quantifiers that are too complex.');
  }

  const seenFlags = new Set();
  for (const ch of rawFlags) {
    if (!'imsu'.includes(ch)) {
      if (ch === 'g' || ch === 'y') continue;
      throw new SearchSyntaxError(`Unsupported regex flag "${ch}". Supported flags: i, m, s, u.`);
    }
    seenFlags.add(ch);
  }
  const flags = [...seenFlags].join('') || '';
  try {
    return new RegExp(pattern, flags);
  } catch (err) {
    throw new SearchSyntaxError(`Invalid regular expression: ${err.message}`);
  }
}

function readQuoted(input, startIdx, quoteChar) {
  let out = '';
  let i = startIdx + 1;
  while (i < input.length) {
    const ch = input[i];
    if (ch === '\\' && i + 1 < input.length) {
      out += input[i + 1];
      i += 2;
      continue;
    }
    if (ch === quoteChar) {
      return { value: out, nextIndex: i + 1 };
    }
    out += ch;
    i += 1;
  }
  throw new SearchSyntaxError(`Unclosed ${quoteChar} quote in search query.`);
}

function readRegexLiteral(input, startIdx) {
  let pattern = '';
  let i = startIdx + 1;
  let inClass = false;
  let closed = false;

  while (i < input.length) {
    const ch = input[i];
    if (ch === '\\' && i + 1 < input.length) {
      pattern += ch + input[i + 1];
      i += 2;
      continue;
    }
    if (ch === '[') {
      inClass = true;
    } else if (ch === ']') {
      inClass = false;
    } else if (ch === '/' && !inClass) {
      closed = true;
      i += 1;
      break;
    }
    pattern += ch;
    i += 1;
  }

  if (!closed) {
    throw new SearchSyntaxError('Unclosed /regex/ literal (missing closing /).');
  }

  let flags = '';
  while (i < input.length && /[a-zA-Z]/.test(input[i])) {
    flags += input[i];
    i += 1;
  }

  const regex = compileSafeRegex(pattern, flags);
  return { pattern, flags, regex, nextIndex: i };
}

export function tokenizeSearchQuery(input) {
  const tokens = [];
  let i = 0;

  while (i < input.length) {
    if (/\s/.test(input[i])) {
      i += 1;
      continue;
    }

    const ch = input[i];
    const next = input[i + 1];

    if (ch === '(') {
      tokens.push({ type: 'LPAREN' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN' });
      i += 1;
      continue;
    }
    if (ch === '&' && next === '&') {
      tokens.push({ type: 'AND' });
      i += 2;
      continue;
    }
    if (ch === '|' && next === '|') {
      tokens.push({ type: 'OR' });
      i += 2;
      continue;
    }
    if (ch === '!') {
      tokens.push({ type: 'NOT' });
      i += 1;
      continue;
    }
    if (ch === '-' && i + 1 < input.length && !/\s/.test(next)) {
      tokens.push({ type: 'NOT' });
      i += 1;
      continue;
    }

    // Check optional field prefix (title:, tag:, mood:, date:, body:, subtitle:, space:, has:)
    let field = null;
    const prefixMatch = input.slice(i).match(/^([a-zA-Z]+):/);
    if (prefixMatch && VALID_FIELDS.has(prefixMatch[1].toLowerCase())) {
      field = prefixMatch[1].toLowerCase();
      i += prefixMatch[0].length;
      if (i >= input.length || /\s/.test(input[i]) || input[i] === ')') {
        throw new SearchSyntaxError(`Expected a value after "${field}:".`);
      }
    }

    const valChar = input[i];
    if (valChar === '"' || valChar === "'") {
      const { value, nextIndex } = readQuoted(input, i, valChar);
      tokens.push({ type: 'TERM', field, value, quoted: true, isRegex: false });
      i = nextIndex;
      continue;
    }

    if (valChar === '/') {
      const { regex, pattern, flags, nextIndex } = readRegexLiteral(input, i);
      tokens.push({ type: 'TERM', field, isRegex: true, regex, pattern, flags });
      i = nextIndex;
      continue;
    }

    // Bare word until whitespace or delimiter
    let word = '';
    while (i < input.length) {
      const c = input[i];
      if (/\s/.test(c) || c === '(' || c === ')' || (c === '&' && input[i + 1] === '&') || (c === '|' && input[i + 1] === '|')) {
        break;
      }
      word += c;
      i += 1;
    }

    if (!field) {
      if (word === 'AND') {
        tokens.push({ type: 'AND' });
        continue;
      }
      if (word === 'OR') {
        tokens.push({ type: 'OR' });
        continue;
      }
      if (word === 'NOT') {
        tokens.push({ type: 'NOT' });
        continue;
      }
    }

    tokens.push({ type: 'TERM', field, value: word, quoted: false, isRegex: false });
  }

  return tokens;
}

// Coalesce multi-word natural date sequences (e.g., `16 Dec 2026` or `Dec 16 2026`) into a single TERM
// when adjacent bare non-quoted, non-field words match `extractDateSearchPatterns`.
function coalesceDateRuns(tokens) {
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (t.type !== 'TERM' || t.field || t.quoted || t.isRegex) {
      out.push(t);
      i += 1;
      continue;
    }

    // Try 3-word then 2-word natural date span before settling for single bare word
    let matchedSpan = 0;
    for (const span of [3, 2]) {
      if (i + span > tokens.length) continue;
      const slice = tokens.slice(i, i + span);
      if (slice.every((item) => item.type === 'TERM' && !item.field && !item.quoted && !item.isRegex)) {
        const joined = slice.map((item) => item.value).join(' ');
        if (extractDateSearchPatterns(joined).length > 0) {
          out.push({
            type: 'TERM',
            field: null,
            value: joined,
            quoted: false,
            isRegex: false,
            wordTerms: slice.map((item) => item.value),
          });
          i += span;
          matchedSpan = span;
          break;
        }
      }
    }
    if (matchedSpan) continue;

    out.push(t);
    i += 1;
  }
  return out;
}

export function parseSearchQuery(rawQuery) {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return null;

  const tokens = coalesceDateRuns(tokenizeSearchQuery(trimmed));
  if (tokens.length === 0) return null;

  let pos = 0;

  function peek() {
    return tokens[pos] || null;
  }
  function consume() {
    const t = tokens[pos];
    pos += 1;
    return t;
  }

  function isImplicitAndStart(tok) {
    return tok && (tok.type === 'TERM' || tok.type === 'NOT' || tok.type === 'LPAREN');
  }

  function parseOr() {
    let left = parseAnd();
    while (peek()?.type === 'OR') {
      consume();
      if (!peek() || peek().type === 'RPAREN' || peek().type === 'OR' || peek().type === 'AND') {
        throw new SearchSyntaxError('Expected a search term after "||".');
      }
      const right = parseAnd();
      left = { type: 'OR', left, right };
    }
    return left;
  }

  function parseAnd() {
    let left = parseUnary();
    while (true) {
      const nextTok = peek();
      if (nextTok?.type === 'AND') {
        consume();
        if (!peek() || peek().type === 'RPAREN' || peek().type === 'OR' || peek().type === 'AND') {
          throw new SearchSyntaxError('Expected a search term after "&&".');
        }
        const right = parseUnary();
        left = { type: 'AND', left, right };
      } else if (isImplicitAndStart(nextTok)) {
        const right = parseUnary();
        left = { type: 'AND', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary() {
    if (peek()?.type === 'NOT') {
      consume();
      if (!peek() || peek().type === 'RPAREN' || peek().type === 'OR' || peek().type === 'AND') {
        throw new SearchSyntaxError('Expected a search term after NOT ("!" / "-").');
      }
      return { type: 'NOT', child: parseUnary() };
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) {
      throw new SearchSyntaxError('Incomplete search expression.');
    }
    if (tok.type === 'LPAREN') {
      consume();
      if (peek()?.type === 'RPAREN') {
        throw new SearchSyntaxError('Empty parentheses "()" in search query.');
      }
      const inner = parseOr();
      if (peek()?.type !== 'RPAREN') {
        throw new SearchSyntaxError('Missing closing ")" in search query.');
      }
      consume();
      return inner;
    }
    if (tok.type === 'TERM') {
      consume();
      return {
        type: 'LEAF',
        field: tok.field || null,
        isRegex: Boolean(tok.isRegex),
        value: tok.value || '',
        regex: tok.regex || null,
        quoted: Boolean(tok.quoted),
        wordTerms: tok.wordTerms || null,
        datePatterns: !tok.isRegex ? extractDateSearchPatterns(tok.value) : [],
      };
    }
    throw new SearchSyntaxError(`Unexpected token in search query.`);
  }

  const ast = parseOr();
  if (pos < tokens.length) {
    throw new SearchSyntaxError('Unexpected ")" or extra syntax in search query.');
  }
  return ast;
}

export function astHasRegex(node) {
  if (!node) return false;
  if (node.type === 'LEAF') return Boolean(node.isRegex);
  if (node.type === 'NOT') return astHasRegex(node.child);
  return astHasRegex(node.left) || astHasRegex(node.right);
}

// Wrap SQL boolean expression so NULLs evaluate strictly to 0, preventing 3-valued NOT/AND bugs
function compileLeafToSql(leaf, params, nowTimestamp) {
  const v = leaf.value;
  const effectiveDateExpr =
    "COALESCE(NULLIF(date_tag, ''), substr(CASE WHEN is_draft = 0 AND scheduled_at IS NOT NULL THEN scheduled_at ELSE created_at END, 1, 10))";

  if (leaf.field === 'title') {
    params.push(v);
    return "(CASE WHEN instr(LOWER(COALESCE(title, '')), LOWER(?)) > 0 THEN 1 ELSE 0 END)";
  }
  if (leaf.field === 'subtitle') {
    params.push(nowTimestamp, v);
    return "(CASE WHEN (unlock_at IS NULL OR unlock_at <= ?) AND instr(LOWER(COALESCE(subtitle, '')), LOWER(?)) > 0 THEN 1 ELSE 0 END)";
  }
  if (leaf.field === 'body') {
    params.push(nowTimestamp, v);
    return "(CASE WHEN (unlock_at IS NULL OR unlock_at <= ?) AND passphrase_hash IS NULL AND instr(LOWER(COALESCE(body, '')), LOWER(?)) > 0 THEN 1 ELSE 0 END)";
  }
  if (leaf.field === 'mood') {
    params.push(v);
    return "(CASE WHEN LOWER(COALESCE(mood, '')) = LOWER(?) THEN 1 ELSE 0 END)";
  }
  if (leaf.field === 'tag') {
    params.push(v);
    return '(CASE WHEN id IN (SELECT pt.post_id FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE instr(LOWER(t.name), LOWER(?)) > 0) THEN 1 ELSE 0 END)';
  }
  if (leaf.field === 'space') {
    params.push(v);
    return '(CASE WHEN space_id IN (SELECT id FROM spaces WHERE instr(LOWER(name), LOWER(?)) > 0) THEN 1 ELSE 0 END)';
  }
  if (leaf.field === 'date') {
    const pats = leaf.datePatterns.length > 0 ? leaf.datePatterns : [v];
    const sub = pats.map(() => `instr(LOWER(${effectiveDateExpr}), LOWER(?)) > 0`);
    params.push(...pats);
    return `(CASE WHEN ${sub.join(' OR ')} THEN 1 ELSE 0 END)`;
  }
  if (leaf.field === 'has') {
    const kind = v.toLowerCase();
    if (kind === 'pin' || kind === 'pinned') return '(CASE WHEN is_pinned = 1 THEN 1 ELSE 0 END)';
    if (kind === 'draft') return '(CASE WHEN is_draft = 1 THEN 1 ELSE 0 END)';
    if (kind === 'lock' || kind === 'locked') return '(CASE WHEN passphrase_hash IS NOT NULL THEN 1 ELSE 0 END)';
    if (kind === 'timelock' || kind === 'sealed') {
      params.push(nowTimestamp);
      return '(CASE WHEN unlock_at IS NOT NULL AND unlock_at > ? THEN 1 ELSE 0 END)';
    }
    if (kind === 'vanish') return '(CASE WHEN vanish_at IS NOT NULL THEN 1 ELSE 0 END)';
    if (kind === 'image' || kind === 'photo') {
      params.push(nowTimestamp);
      return "(CASE WHEN (unlock_at IS NULL OR unlock_at <= ?) AND passphrase_hash IS NULL AND instr(LOWER(COALESCE(body, '')), '<img') > 0 THEN 1 ELSE 0 END)";
    }
    if (kind === 'audio' || kind === 'voice') {
      params.push(nowTimestamp);
      return "(CASE WHEN (unlock_at IS NULL OR unlock_at <= ?) AND passphrase_hash IS NULL AND instr(LOWER(COALESCE(body, '')), '<audio') > 0 THEN 1 ELSE 0 END)";
    }
    if (kind === 'mood') return "(CASE WHEN mood IS NOT NULL AND mood != '' THEN 1 ELSE 0 END)";
    if (kind === 'subtitle') {
      params.push(nowTimestamp);
      return "(CASE WHEN (unlock_at IS NULL OR unlock_at <= ?) AND subtitle IS NOT NULL AND subtitle != '' THEN 1 ELSE 0 END)";
    }
    return '0';
  }

  // Unqualified term (single word, quoted phrase, or coalesced date phrase)
  const parts = [
    "instr(LOWER(COALESCE(title, '')), LOWER(?)) > 0",
    "((unlock_at IS NULL OR unlock_at <= ?) AND instr(LOWER(COALESCE(subtitle, '')), LOWER(?)) > 0)",
    "((unlock_at IS NULL OR unlock_at <= ?) AND passphrase_hash IS NULL AND instr(LOWER(COALESCE(body, '')), LOWER(?)) > 0)",
    `instr(LOWER(${effectiveDateExpr}), LOWER(?)) > 0`,
    "LOWER(COALESCE(mood, '')) = LOWER(?)",
    'id IN (SELECT pt.post_id FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE instr(LOWER(t.name), LOWER(?)) > 0)',
  ];
  params.push(v, nowTimestamp, v, nowTimestamp, v, v, v, v);

  for (const pat of leaf.datePatterns) {
    parts.push(`instr(${effectiveDateExpr}, ?) > 0`);
    params.push(pat);
  }

  // If coalesced multi-word date phrase, also allow matching each word independently in title/body
  if (leaf.wordTerms && leaf.wordTerms.length > 1) {
    const wordClauses = [];
    for (const w of leaf.wordTerms) {
      wordClauses.push(
        "(instr(LOWER(COALESCE(title, '')), LOWER(?)) > 0 OR ((unlock_at IS NULL OR unlock_at <= ?) AND instr(LOWER(COALESCE(subtitle, '')), LOWER(?)) > 0) OR ((unlock_at IS NULL OR unlock_at <= ?) AND passphrase_hash IS NULL AND instr(LOWER(COALESCE(body, '')), LOWER(?)) > 0))"
      );
      params.push(w, nowTimestamp, w, nowTimestamp, w);
    }
    parts.push(`(${wordClauses.join(' AND ')})`);
  }

  return `(CASE WHEN (${parts.join(' OR ')}) THEN 1 ELSE 0 END)`;
}

export function compileAstToSql(node, params, nowTimestamp) {
  if (!node) return '1';
  if (node.type === 'LEAF') {
    return compileLeafToSql(node, params, nowTimestamp);
  }
  if (node.type === 'NOT') {
    return `(CASE WHEN ${compileAstToSql(node.child, params, nowTimestamp)} = 0 THEN 1 ELSE 0 END)`;
  }
  if (node.type === 'AND') {
    const l = compileAstToSql(node.left, params, nowTimestamp);
    const r = compileAstToSql(node.right, params, nowTimestamp);
    return `(CASE WHEN (${l}) = 1 AND (${r}) = 1 THEN 1 ELSE 0 END)`;
  }
  if (node.type === 'OR') {
    const l = compileAstToSql(node.left, params, nowTimestamp);
    const r = compileAstToSql(node.right, params, nowTimestamp);
    return `(CASE WHEN (${l}) = 1 OR (${r}) = 1 THEN 1 ELSE 0 END)`;
  }
  return '1';
}

function stripBasicHtml(html) {
  if (!html) return '';
  return String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function matchTextOrRegex(targetText, leaf) {
  const text = String(targetText || '');
  if (leaf.isRegex) {
    return leaf.regex.test(text);
  }
  return text.toLowerCase().includes(leaf.value.toLowerCase());
}

export function evalSearchAst(node, ctx, nowTimestamp) {
  if (!node) return true;
  if (node.type === 'NOT') return !evalSearchAst(node.child, ctx, nowTimestamp);
  if (node.type === 'AND') return evalSearchAst(node.left, ctx, nowTimestamp) && evalSearchAst(node.right, ctx, nowTimestamp);
  if (node.type === 'OR') return evalSearchAst(node.left, ctx, nowTimestamp) || evalSearchAst(node.right, ctx, nowTimestamp);

  const isTimeLocked = Boolean(ctx.unlock_at && ctx.unlock_at > nowTimestamp);
  const title = ctx.title || '';
  const subtitle = isTimeLocked ? '' : ctx.subtitle || '';
  const bodyPlain = isTimeLocked || ctx.passphrase_hash ? '' : stripBasicHtml(ctx.body || '');
  const bodyRaw = isTimeLocked || ctx.passphrase_hash ? '' : ctx.body || '';
  const effectiveDate =
    ctx.date_tag ||
    String(!ctx.is_draft && ctx.scheduled_at ? ctx.scheduled_at : ctx.created_at || '').slice(0, 10);
  const mood = ctx.mood || '';
  const tagNames = ctx.tagNames || [];
  const spaceName = ctx.spaceName || '';

  if (node.field === 'title') return matchTextOrRegex(title, node);
  if (node.field === 'subtitle') return matchTextOrRegex(subtitle, node);
  if (node.field === 'body') return matchTextOrRegex(bodyPlain, node);
  if (node.field === 'mood') {
    return node.isRegex ? matchTextOrRegex(mood, node) : mood.toLowerCase() === node.value.toLowerCase();
  }
  if (node.field === 'tag') {
    return tagNames.some((t) => matchTextOrRegex(t, node));
  }
  if (node.field === 'space') {
    return matchTextOrRegex(spaceName, node);
  }
  if (node.field === 'date') {
    if (node.isRegex) return matchTextOrRegex(effectiveDate, node);
    const pats = node.datePatterns.length > 0 ? node.datePatterns : [node.value];
    return pats.some((p) => effectiveDate.toLowerCase().includes(p.toLowerCase()));
  }
  if (node.field === 'has') {
    const kind = node.value.toLowerCase();
    if (kind === 'pin' || kind === 'pinned') return Boolean(ctx.is_pinned);
    if (kind === 'draft') return Boolean(ctx.is_draft);
    if (kind === 'lock' || kind === 'locked') return Boolean(ctx.passphrase_hash);
    if (kind === 'timelock' || kind === 'sealed') return isTimeLocked;
    if (kind === 'vanish') return Boolean(ctx.vanish_at);
    if (kind === 'image' || kind === 'photo') return bodyRaw.toLowerCase().includes('<img');
    if (kind === 'audio' || kind === 'voice') return bodyRaw.toLowerCase().includes('<audio');
    if (kind === 'mood') return Boolean(mood);
    if (kind === 'subtitle') return Boolean(subtitle);
    return false;
  }

  // Unqualified term across all safe fields
  if (
    matchTextOrRegex(title, node) ||
    matchTextOrRegex(subtitle, node) ||
    matchTextOrRegex(bodyPlain, node) ||
    matchTextOrRegex(effectiveDate, node) ||
    (!node.isRegex && mood.toLowerCase() === node.value.toLowerCase()) ||
    tagNames.some((t) => matchTextOrRegex(t, node))
  ) {
    return true;
  }
  if (!node.isRegex && node.datePatterns.length > 0) {
    if (node.datePatterns.some((p) => effectiveDate.includes(p))) return true;
  }
  if (!node.isRegex && node.wordTerms && node.wordTerms.length > 1) {
    const hay = `${title}\n${subtitle}\n${bodyPlain}`.toLowerCase();
    if (node.wordTerms.every((w) => hay.includes(w.toLowerCase()))) return true;
  }
  return false;
}
