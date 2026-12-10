import DOMPurify from "dompurify";

const apiBase = import.meta.env.VITE_API_BASE_URL || "";

export function toPublicUrl(maybePath) {
  if (!maybePath) return "";
  if (/^(blob:|https?:\/\/)/i.test(maybePath)) return maybePath;
  const base = String(apiBase).replace(/\/$/, "");
  const path = String(maybePath).startsWith("/") ? maybePath : `/${maybePath}`;
  return `${base}${path}`;
}

export function blogImages(item) {
  return Array.isArray(item?.images) ? item.images.filter(Boolean) : [];
}

/** The post's main image: its featured image, or (older posts) the first gallery image. */
export function coverImage(item) {
  return item?.featuredImage || blogImages(item)[0] || "";
}

/** Gallery images, excluding the one already used as the cover. */
export function galleryImages(item) {
  const imgs = blogImages(item);
  return item?.featuredImage ? imgs : imgs.slice(1);
}

export function blogDate(item) {
  const raw = item?.publishedAt || item?.createdAt;
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function blogExcerpt(item, maxLen = 180) {
  const source = String(item?.excerpt || "").trim() || stripMarkup(item?.description);
  if (source.length <= maxLen) return source;
  return `${source.slice(0, maxLen - 1).replace(/\s+\S*$/, "")}…`;
}

/** True when the summary just repeats how the post begins (e.g. filled from the first paragraph). */
export function excerptRepeatsContent(item) {
  const norm = (t) => String(t || "").replace(/[…\s]+/g, " ").trim().toLowerCase();
  const ex = norm(item?.excerpt).replace(/ ?\.\.\.$/, "");
  if (!ex) return false;
  return norm(stripMarkup(item?.description)).startsWith(ex.slice(0, Math.max(40, ex.length - 2)));
}

export function readingMinutes(text) {
  const words = stripMarkup(text).trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function isHtmlContent(text) {
  return /^\s*<(p|h[1-6]|ul|ol|blockquote|div|hr)[\s>/]/i.test(String(text || ""));
}

function stripMarkup(text) {
  const raw = String(text || "");
  if (isHtmlContent(raw)) {
    return raw
      .replace(/<\/(p|h[1-6]|li|blockquote)>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }
  return raw
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/^[-*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Splits plain-text post content into blocks. Supports a small, safe subset:
 * blank line = new paragraph, "## " / "### " = heading, "- " or "* " = list item.
 */
export function parseBlogContent(text) {
  const blocks = [];
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  let para = [];
  let list = null;

  const flushPara = () => {
    if (para.length) blocks.push({ type: "p", text: para.join("\n") });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push({ type: "ul", items: list });
    list = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const heading = line.match(/^(#{2,3})\s+(.*)$/);
    const item = line.match(/^\s*[-*]\s+(.*)$/);

    if (!line.trim()) {
      flushPara();
      flushList();
    } else if (heading) {
      flushPara();
      flushList();
      blocks.push({ type: heading[1].length === 2 ? "h2" : "h3", text: heading[2] });
    } else if (item) {
      flushPara();
      (list ||= []).push(item[1]);
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return blocks;
}

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Returns post content as HTML; older plain-text posts are converted. */
export function contentToHtml(text) {
  const raw = String(text || "");
  if (!raw.trim()) return "";
  if (isHtmlContent(raw)) return raw;
  return parseBlogContent(raw)
    .map((b) => {
      if (b.type === "ul") return `<ul>${b.items.map((i) => `<li><p>${escapeHtml(i)}</p></li>`).join("")}</ul>`;
      if (b.type === "h2" || b.type === "h3") return `<${b.type}>${escapeHtml(b.text)}</${b.type}>`;
      // One paragraph per line, so changing a line to a heading affects only that line.
      return b.text
        .split("\n")
        .map((line) => `<p>${escapeHtml(line)}</p>`)
        .join("");
    })
    .join("");
}

let purifyHooked = false;
/** Cleans post HTML before it is put on the public page (no scripts, safe links). */
export function sanitizeBlogHtml(html) {
  if (!purifyHooked) {
    DOMPurify.addHook("afterSanitizeAttributes", (node) => {
      // Keep colours/alignment, drop font size, family and line height so text matches the site.
      if (node.hasAttribute && node.hasAttribute("style")) {
        const st = node.style;
        st.removeProperty("font-size");
        st.removeProperty("font-family");
        st.removeProperty("line-height");
        if (!st.cssText.trim()) node.removeAttribute("style");
      }
      if (node.tagName === "A") {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }
    });
    purifyHooked = true;
  }
  return DOMPurify.sanitize(contentToHtml(html), {
    ALLOWED_TAGS: [
      "p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "code", "mark", "span",
      "a", "ul", "ol", "li", "blockquote", "hr", "div",
    ],
    // data-* attributes carry divider style, spacer size and callout tone.
    ALLOWED_ATTR: ["href", "target", "rel", "style", "data-color", "data-variant", "data-spacer", "data-callout", "class"],
  });
}
