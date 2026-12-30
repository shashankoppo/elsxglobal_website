/**
 * Strip active content from staff-edited mail HTML.
 * Placeholders are interpolated first; the result is never a raw document.
 */

export function sanitizeMailHtml(html: string): string {
  return String(html || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?(script|iframe|object|embed|form|link|meta|base|svg|math)[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action|formaction)\s*=\s*(['"]?)\s*(javascript|data|vbscript):/gi, '$1=$2#')
    .replace(/javascript:/gi, '')
    .replace(/expression\s*\(/gi, '');
}
