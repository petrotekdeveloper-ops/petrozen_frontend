import { contentToHtml } from "@/lib/blog";

export const IMPORT_ACCEPT = ".docx,.md,.markdown,.txt,.html,.htm";
export const IMPORT_MAX_BYTES = 25 * 1024 * 1024;
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_MAX_SIDE = 2400;

// Hands a picked file from the Blogs list to the editor page (same SPA, no storage needed).
let pendingImportFile = null;
export function setPendingImport(file) {
  pendingImportFile = file || null;
}
export function takePendingImport() {
  const f = pendingImportFile;
  pendingImportFile = null;
  return f;
}

function extOf(name) {
  const m = String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

export function isImportableFile(file) {
  return ["docx", "md", "markdown", "txt", "html", "htm"].includes(extOf(file?.name));
}

function titleFromFileName(name) {
  return String(name || "")
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

async function fileToHtml(file) {
  const ext = extOf(file.name);
  const warnings = [];

  if (ext === "docx") {
    const mammoth = (await import("mammoth")).default;
    const result = await mammoth.convertToHtml(
      { arrayBuffer: await file.arrayBuffer() },
      {
        styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh"],
        convertImage: mammoth.images.imgElement((image) =>
          image.read("base64").then((data) => ({ src: `data:${image.contentType};base64,${data}` })),
        ),
      },
    );
    for (const m of result.messages || []) if (m.type === "warning") warnings.push(m.message);
    return { html: result.value, warnings };
  }

  const text = await file.text();
  if (ext === "md" || ext === "markdown") {
    const { marked } = await import("marked");
    return { html: marked.parse(text, { gfm: true, breaks: false }), warnings };
  }
  if (ext === "html" || ext === "htm") {
    const doc = new DOMParser().parseFromString(text, "text/html");
    doc.querySelectorAll("script, style, noscript, iframe, object, embed, nav, header, footer, form").forEach((n) => n.remove());
    return { html: doc.body?.innerHTML || "", warnings };
  }
  return { html: contentToHtml(text), warnings };
}

function dataUrlToBlob(dataUrl) {
  const [head, body] = String(dataUrl).split(",");
  const mime = (head.match(/data:([^;]+)/) || [])[1] || "application/octet-stream";
  const bin = atob(body || "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/** Makes an uploadable JPEG/PNG under 5 MB; other formats are redrawn as JPEG. Returns null if unusable. */
async function toUploadableImage(blob, baseName) {
  const okType = blob.type === "image/jpeg" || blob.type === "image/png";
  if (okType && blob.size <= IMAGE_MAX_BYTES) {
    return new File([blob], `${baseName}.${blob.type === "image/png" ? "png" : "jpg"}`, { type: blob.type });
  }
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const out = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.86));
    if (!out || out.size > IMAGE_MAX_BYTES) return null;
    return new File([out], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return null; // e.g. EMF/WMF drawings the browser cannot read
  }
}

const KEEP_TAGS = new Set([
  "P", "H2", "H3", "H4", "STRONG", "B", "EM", "I", "U", "S", "CODE", "A", "UL", "OL", "LI", "BLOCKQUOTE", "HR", "BR", "MARK", "SPAN",
]);

/** Simplifies imported HTML to what the editor supports. */
function normalize(root) {
  // Heading levels: the top remaining level becomes the editor's "Heading 1" (h2),
  // lower levels follow, capped at h4. (The post title is the page's only h1.)
  const headings = [...root.querySelectorAll("h1, h2, h3, h4, h5, h6")];
  const topLevel = Math.min(...headings.map((h) => Number(h.tagName[1])), 6);
  headings.forEach((h) => {
    const level = Number(h.tagName[1]);
    const next = Math.min(Math.max(level - topLevel + 2, 2), 4);
    const el = root.ownerDocument.createElement(`h${next}`);
    el.innerHTML = h.innerHTML;
    h.replaceWith(el);
  });
  // Tables: keep each row as a paragraph of cell text.
  root.querySelectorAll("table").forEach((t) => {
    const frag = root.ownerDocument.createDocumentFragment();
    t.querySelectorAll("tr").forEach((tr) => {
      const p = root.ownerDocument.createElement("p");
      p.textContent = [...tr.children].map((c) => c.textContent.trim()).filter(Boolean).join("  ·  ");
      if (p.textContent) frag.appendChild(p);
    });
    t.replaceWith(frag);
  });
  // Code blocks: keep as paragraphs.
  root.querySelectorAll("pre").forEach((pre) => {
    const p = root.ownerDocument.createElement("p");
    p.innerHTML = `<code>${pre.textContent.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])}</code>`;
    pre.replaceWith(p);
  });
  // Unwrap anything else (div, section, font, sup…) but keep its content.
  [...root.querySelectorAll("*")].reverse().forEach((el) => {
    if (!KEEP_TAGS.has(el.tagName)) el.replaceWith(...el.childNodes);
  });
  // Drop attributes except link targets; drop empty paragraphs; remove Word bookmark anchors.
  root.querySelectorAll("*").forEach((el) => {
    [...el.attributes].forEach((a) => {
      if (!(el.tagName === "A" && a.name === "href")) el.removeAttribute(a.name);
    });
    if (el.tagName === "A" && !el.getAttribute("href")) el.replaceWith(...el.childNodes);
  });
  root.querySelectorAll("p, h2, h3, h4").forEach((el) => {
    if (!el.textContent.trim()) el.remove();
  });
  // Loose text at the top level → paragraphs.
  [...root.childNodes].forEach((n) => {
    if (n.nodeType === 3 && n.textContent.trim()) {
      const p = root.ownerDocument.createElement("p");
      p.textContent = n.textContent.trim();
      n.replaceWith(p);
    } else if (n.nodeType === 3) {
      n.remove();
    }
  });
}

/**
 * Reads a .docx / .md / .txt / .html file and returns everything needed to fill a post:
 * { title, contentHtml, excerpt, featuredFile, galleryFiles, stats, warnings }
 */
export async function importBlogFile(file) {
  if (!file) throw new Error("No file selected.");
  if (!isImportableFile(file)) throw new Error("Unsupported file. Use a Word (.docx), Markdown (.md), text (.txt) or HTML file.");
  if (file.size > IMPORT_MAX_BYTES) throw new Error("File is larger than 25 MB.");

  const { html, warnings } = await fileToHtml(file);
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, "text/html");
  const root = doc.getElementById("root");

  // Pull images out of the text; they become the featured image + gallery.
  const imageSources = [...root.querySelectorAll("img")].map((img) => {
    const src = img.getAttribute("src") || "";
    img.remove();
    return src;
  });

  // Title: first H1, else first heading, else a short first paragraph, else the file name.
  let title = "";
  const h1 = root.querySelector("h1");
  const firstHeading = h1 || root.querySelector("h2, h3");
  const firstBlock = root.querySelector("p, h1, h2, h3, h4, h5, h6");
  if (firstHeading && (h1 || firstHeading === firstBlock)) {
    title = firstHeading.textContent.trim();
    firstHeading.remove();
  } else if (firstBlock && firstBlock.tagName === "P" && firstBlock.textContent.trim().length <= 120 && firstBlock.querySelector("strong, b")) {
    title = firstBlock.textContent.trim();
    firstBlock.remove();
  }
  if (!title) title = titleFromFileName(file.name);

  normalize(root);
  const contentHtml = root.innerHTML.trim();

  const firstPara = [...root.querySelectorAll("p")].map((p) => p.textContent.trim()).find((t) => t.length > 40) || "";
  const excerpt = firstPara.length > 280 ? `${firstPara.slice(0, 277).replace(/\s+\S*$/, "")}…` : firstPara;

  const base = (title || "image").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "image";
  const images = [];
  let skippedImages = 0;
  for (let i = 0; i < imageSources.length; i += 1) {
    const src = imageSources[i];
    if (!src.startsWith("data:")) {
      skippedImages += 1; // linked images in HTML/Markdown are not downloaded
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    const f = await toUploadableImage(dataUrlToBlob(src), `${base}-${i + 1}`);
    if (f) images.push(f);
    else skippedImages += 1;
  }

  const words = root.textContent.trim().split(/\s+/).filter(Boolean).length;
  return {
    title,
    contentHtml,
    excerpt,
    featuredFile: images[0] || null,
    galleryFiles: images.slice(1),
    stats: { words, images: images.length, skippedImages, fileName: file.name },
    warnings,
  };
}
