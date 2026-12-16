import DOMPurify from 'dompurify';
import { rewriteHtmlMediaUrls } from './nativeMobile';

export function sanitizeHTML(dirty) {
  const clean = DOMPurify.sanitize(dirty || '', {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'em', 'u', 's', 'del', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a', 'img', 'audio', 'source',
      'label', 'input', 'span', 'div', 'hr',
    ],
    ALLOWED_ATTR: [
      'href', 'src', 'alt', 'title', 'class', 'target', 'rel', 'width', 'height',
      'controls', 'type', 'checked', 'disabled', 'data-type', 'data-checked',
    ],
    ALLOW_DATA_ATTR: false,
  });
  return rewriteHtmlMediaUrls(clean);
}

export function sanitizeText(text) {
  if (!text) return '';
  return text.replace(/[<>&"']/g, (c) => {
    const map = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' };
    return map[c];
  });
}

export function stripHTML(html) {
  if (!html) return '';
  const fragment = DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true });
  return (fragment.textContent || '').trim();
}
