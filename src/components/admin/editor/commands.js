import {
  Pilcrow,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Info,
  CheckCircle2,
  AlertTriangle,
  Minus,
  MoreHorizontal,
  RectangleHorizontal,
  SeparatorHorizontal,
  MoveVertical,
} from "lucide-react";

/**
 * If the cursor sits in a paragraph/heading that contains line breaks (Shift+Enter,
 * pasted text, older posts), split out just the cursor's line into its own block.
 * Then a style change only affects that line, not the whole block.
 */
export function isolateCurrentLine(editor) {
  const { state } = editor;
  const { $from, $to } = state.selection;
  if ($from.parent !== $to.parent) return false;
  const block = $from.parent;
  if (!block.isTextblock) return false;

  const blockStart = $from.start();
  const breaks = [];
  block.forEach((child, offset) => {
    if (child.type.name === "hardBreak") breaks.push(blockStart + offset);
  });
  if (!breaks.length) return false;

  const prev = [...breaks].reverse().find((p) => p < $from.pos);
  const next = breaks.find((p) => p >= $to.pos);
  if (prev === undefined && next === undefined) return false;

  const tr = state.tr;
  // Later position first so the earlier one does not shift.
  if (next !== undefined) {
    tr.delete(next, next + 1);
    tr.split(next);
  }
  if (prev !== undefined) {
    tr.delete(prev, prev + 1);
    tr.split(prev);
  }
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}

/** Changes only the current line/block to a paragraph or heading. */
export function setBlockType(editor, type) {
  isolateCurrentLine(editor);
  const chain = editor.chain().focus();
  if (type === "p") return chain.setParagraph().run();
  const level = Number(String(type).replace("h", ""));
  return chain.setHeading({ level }).run();
}

/**
 * Everything that can be inserted from the "+" button, the Insert menu and "/" commands.
 * `keywords` help the slash search.
 */
export const BLOCK_ITEMS = [
  { group: "Text", id: "p", label: "Paragraph", hint: "Plain body text", icon: Pilcrow, keywords: "text normal body",
    run: (e) => setBlockType(e, "p") },
  { group: "Text", id: "h2", label: "Heading 1", hint: "Section title", icon: Heading1, keywords: "title h1 big",
    run: (e) => setBlockType(e, "h2") },
  { group: "Text", id: "h3", label: "Heading 2", hint: "Sub-section", icon: Heading2, keywords: "subtitle h2",
    run: (e) => setBlockType(e, "h3") },
  { group: "Text", id: "h4", label: "Heading 3", hint: "Small heading", icon: Heading3, keywords: "h3 small",
    run: (e) => setBlockType(e, "h4") },

  { group: "Lists & quotes", id: "ul", label: "Bulleted list", hint: "Simple list", icon: List, keywords: "bullet unordered points",
    run: (e) => e.chain().focus().toggleBulletList().run() },
  { group: "Lists & quotes", id: "ol", label: "Numbered list", hint: "Steps in order", icon: ListOrdered, keywords: "number ordered steps",
    run: (e) => e.chain().focus().toggleOrderedList().run() },
  { group: "Lists & quotes", id: "quote", label: "Quote", hint: "Pull quote", icon: Quote, keywords: "blockquote citation",
    run: (e) => e.chain().focus().toggleBlockquote().run() },

  { group: "Callout boxes", id: "callout-info", label: "Note box", hint: "Blue highlighted note", icon: Info, keywords: "callout info tip box",
    run: (e) => e.chain().focus().setCallout("info").run() },
  { group: "Callout boxes", id: "callout-success", label: "Tip box", hint: "Green highlighted tip", icon: CheckCircle2, keywords: "callout success tip box",
    run: (e) => e.chain().focus().setCallout("success").run() },
  { group: "Callout boxes", id: "callout-warning", label: "Warning box", hint: "Amber caution box", icon: AlertTriangle, keywords: "callout warning caution alert box",
    run: (e) => e.chain().focus().setCallout("warning").run() },

  { group: "Section breaks", id: "hr-line", label: "Divider line", hint: "Thin full-width line", icon: Minus, keywords: "divider separator hr line split section",
    run: (e) => e.chain().focus().insertContent([{ type: "horizontalRule", attrs: { variant: "line" } }, { type: "paragraph" }]).run() },
  { group: "Section breaks", id: "hr-short", label: "Short divider", hint: "Centred accent line", icon: SeparatorHorizontal, keywords: "divider separator short centre split section",
    run: (e) => e.chain().focus().insertContent([{ type: "horizontalRule", attrs: { variant: "short" } }, { type: "paragraph" }]).run() },
  { group: "Section breaks", id: "hr-dots", label: "Dotted break", hint: "· · · between sections", icon: MoreHorizontal, keywords: "divider dots asterisk break split section",
    run: (e) => e.chain().focus().insertContent([{ type: "horizontalRule", attrs: { variant: "dots" } }, { type: "paragraph" }]).run() },
  { group: "Section breaks", id: "hr-thick", label: "Thick divider", hint: "Bold brand-colour bar", icon: RectangleHorizontal, keywords: "divider bar thick split section",
    run: (e) => e.chain().focus().insertContent([{ type: "horizontalRule", attrs: { variant: "thick" } }, { type: "paragraph" }]).run() },
  { group: "Section breaks", id: "space-sm", label: "Small space", hint: "Extra gap (24px)", icon: MoveVertical, keywords: "space spacer gap padding small",
    run: (e) => e.chain().focus().insertSpacer("sm").run() },
  { group: "Section breaks", id: "space-md", label: "Medium space", hint: "Extra gap (48px)", icon: MoveVertical, keywords: "space spacer gap padding medium",
    run: (e) => e.chain().focus().insertSpacer("md").run() },
  { group: "Section breaks", id: "space-lg", label: "Large space", hint: "Extra gap (96px)", icon: MoveVertical, keywords: "space spacer gap padding large",
    run: (e) => e.chain().focus().insertSpacer("lg").run() },
];

export function filterBlockItems(query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return BLOCK_ITEMS;
  return BLOCK_ITEMS.filter((it) => `${it.label} ${it.keywords} ${it.group}`.toLowerCase().includes(q));
}
