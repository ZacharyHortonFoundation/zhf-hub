// Plain-text helpers. AHA (Dynamics) stored event and opportunity descriptions as rich-text HTML;
// ZHF Hub shows descriptions as plain text with line breaks, so HTML is converted on import and,
// defensively, again when rendering.

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘",
  rdquo: "”", ldquo: "“", hellip: "…", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™",
};

function decodeEntities(s: string) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m);
}

/** HTML tags or encoded characters (&nbsp; &amp; &#39; …) that should be converted for display. */
export function looksLikeHtml(s: string | null | undefined) {
  return (
    !!s &&
    (/<\/?(p|div|span|br|h[1-6]|ul|ol|li|strong|em|b|i|a|table|img|figure)\b[^>]*>/i.test(s) ||
      /&(nbsp|amp|quot|apos|lt|gt|rsquo|lsquo|rdquo|ldquo|ndash|mdash|hellip|bull|#\d+|#x[0-9a-f]+);/i.test(s))
  );
}

/** HTML → readable plain text: paragraphs as blank-line breaks, list items as "• ", no markup. */
export function htmlToText(html: string) {
  let s = html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<\/(p|div|h[1-6]|ul|ol|table|tr|blockquote|figure|section)>/gi, "\n\n")
    .replace(/<(p|div|h[1-6]|ul|ol|tr|blockquote|section)(\s[^>]*)?>/gi, "\n")
    .replace(/<\/(td|th)>/gi, "  ")
    .replace(/<[^>]+>/g, "");
  s = decodeEntities(s).replace(/ /g, " ");
  return s
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^• *$/gm, "")
    .trim();
}

/** Description safe to show as plain text (converts leftover HTML). */
export function plainText(s: string | null | undefined) {
  if (!s) return s ?? null;
  return looksLikeHtml(s) ? htmlToText(s) : s;
}
