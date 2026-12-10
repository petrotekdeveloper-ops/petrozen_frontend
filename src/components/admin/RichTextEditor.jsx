import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditor, useEditorState, EditorContent } from "@tiptap/react";
import { BubbleMenu, FloatingMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle, Color } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import { Placeholder, CharacterCount } from "@tiptap/extensions";
import { NodeSelection } from "@tiptap/pm/state";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  List,
  ListOrdered,
  Quote,
  Link2,
  Link2Off,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Undo2,
  Redo2,
  RemoveFormatting,
  Highlighter,
  Baseline,
  Code,
  Maximize2,
  Minimize2,
  Plus,
  ChevronDown,
  Trash2,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Divider, Spacer, Callout } from "@/components/admin/editor/blocks";
import { BLOCK_ITEMS, filterBlockItems, setBlockType } from "@/components/admin/editor/commands";
import BlockMenu from "@/components/admin/editor/BlockMenu";

const TEXT_COLORS = ["#0f172a", "#475569", "#1d4ed8", "#0e7490", "#15803d", "#b45309", "#b91c1c", "#7e22ce"];
const HIGHLIGHTS = ["#fef08a", "#bbf7d0", "#bfdbfe", "#fecaca", "#e9d5ff"];

function ToolbarButton({ active, disabled, onClick, label, children, className, testId }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active ? "true" : "false"}
      disabled={disabled}
      data-testid={testId}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-slate-600 transition-colors",
        "hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-35",
        active && "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Divide() {
  return <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" aria-hidden />;
}

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return { open, setOpen, ref };
}

function SwatchMenu({ icon: Icon, label, colors, current, onPick, onClear, clearLabel }) {
  const { open, setOpen, ref } = usePopover();
  return (
    <div className="relative" ref={ref}>
      <ToolbarButton label={label} active={open} onClick={() => setOpen((o) => !o)}>
        <span className="flex flex-col items-center">
          <Icon className="h-4 w-4" />
          <span className="mt-0.5 h-1 w-4 rounded-full" style={{ background: current || "transparent" }} />
        </span>
      </ToolbarButton>
      {open ? (
        <div className="absolute left-0 top-10 z-40 w-44 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="grid grid-cols-5 gap-1.5">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(c);
                  setOpen(false);
                }}
                className={cn(
                  "h-6 w-6 rounded-md border border-black/10 transition-transform hover:scale-110",
                  current === c && "ring-2 ring-primary ring-offset-1",
                )}
                style={{ background: c }}
                aria-label={c}
              />
            ))}
          </div>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onClear();
              setOpen(false);
            }}
            className="mt-2 w-full rounded-md px-2 py-1 text-left text-xs text-slate-600 hover:bg-slate-100"
          >
            {clearLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Small floating bar (shown over selected text, a spacer or a divider). */
function FloatBar({ children }) {
  return (
    <div className="flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/10">
      {children}
    </div>
  );
}

function ChipButton({ active, onClick, children, label }) {
  return (
    <button
      type="button"
      title={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "h-8 rounded-md px-2.5 text-xs font-medium transition-colors",
        active ? "bg-primary text-primary-foreground" : "text-slate-600 hover:bg-slate-100",
      )}
    >
      {children}
    </button>
  );
}

const selectClass =
  "h-8 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700 outline-none hover:border-slate-300 focus:ring-2 focus:ring-primary/30";

/**
 * Rich text editor for blog content. Value and onChange are HTML strings.
 */
export default function RichTextEditor({ value, onChange, minHeight = 460 }) {
  const [fullscreen, setFullscreen] = useState(false);
  const insertMenu = usePopover();

  // Slash command state: { from, to, query, left, top } or null.
  const [slash, setSlash] = useState(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const slashRef = useRef({ slash: null, items: [], index: 0, dismissedAt: null });
  const slashItems = useMemo(() => (slash ? filterBlockItems(slash.query) : []), [slash]);
  slashRef.current.slash = slash;
  slashRef.current.items = slashItems;
  slashRef.current.index = slashIndex;

  const detectSlash = useCallback((ed) => {
    const { state, view } = ed;
    const { $from, empty } = state.selection;
    const close = () => setSlash((s) => (s ? null : s));
    if (!empty || $from.parent.type.name !== "paragraph" || !ed.isFocused) return close();
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
    const m = before.match(/^\/([^/￼]{0,30})$/);
    if (!m) {
      slashRef.current.dismissedAt = null;
      return close();
    }
    const from = $from.start();
    if (slashRef.current.dismissedAt === from) return close();
    const coords = view.coordsAtPos(from);
    setSlash((prev) => {
      if (prev && prev.from === from && prev.query === m[1]) return prev;
      return { from, to: $from.pos, query: m[1], left: coords.left, top: coords.bottom + 6 };
    });
    setSlashIndex((i) => (slashRef.current.slash?.query === m[1] ? i : 0));
  }, []);

  const runSlashItem = useCallback((ed, item) => {
    const s = slashRef.current.slash;
    if (!s || !item) return;
    ed.chain().focus().deleteRange({ from: s.from, to: ed.state.selection.$from.pos }).run();
    setSlash(null);
    item.run(ed);
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        horizontalRule: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      }),
      Divider,
      Spacer,
      Callout,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({
        includeChildren: true,
        placeholder: ({ node }) => {
          if (node.type.name === "heading") return "Heading";
          return "Type '/' for headings, dividers, spacing and more — or just start writing…";
        },
      }),
      CharacterCount,
    ],
    content: value || "",
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: "blog-content blog-editor focus:outline-none",
        "data-testid": "input-admin-blog-editor",
      },
      handleKeyDown: (_view, event) => {
        const { slash: s, items, index } = slashRef.current;
        if (!s) return false;
        if (event.key === "ArrowDown") {
          setSlashIndex((index + 1) % Math.max(items.length, 1));
          return true;
        }
        if (event.key === "ArrowUp") {
          setSlashIndex((index - 1 + Math.max(items.length, 1)) % Math.max(items.length, 1));
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          if (!items.length) return false;
          event.preventDefault();
          // Run after the key event finishes so the editor is in a clean state.
          queueMicrotask(() => runSlashItem(editorRef.current, items[index]));
          return true;
        }
        if (event.key === "Escape") {
          slashRef.current.dismissedAt = s.from;
          setSlash(null);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange?.(ed.isEmpty ? "" : ed.getHTML());
      detectSlash(ed);
    },
    onSelectionUpdate: ({ editor: ed }) => detectSlash(ed),
    onBlur: () => setSlash(null),
  });
  const editorRef = useRef(null);
  editorRef.current = editor;

  // Load content that arrives after mount (e.g. when editing an existing post).
  useEffect(() => {
    if (!editor) return;
    const current = editor.isEmpty ? "" : editor.getHTML();
    if ((value || "") !== current) editor.commands.setContent(value || "", { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    if (!fullscreen) return undefined;
    const onKey = (e) => e.key === "Escape" && !slashRef.current.slash && setFullscreen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const s = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      if (!ed) return {};
      return {
        bold: ed.isActive("bold"),
        italic: ed.isActive("italic"),
        underline: ed.isActive("underline"),
        strike: ed.isActive("strike"),
        code: ed.isActive("code"),
        bullet: ed.isActive("bulletList"),
        ordered: ed.isActive("orderedList"),
        quote: ed.isActive("blockquote"),
        callout: ed.isActive("callout") ? ed.getAttributes("callout").tone || "info" : "",
        link: ed.isActive("link"),
        block: ed.isActive("heading", { level: 2 })
          ? "h2"
          : ed.isActive("heading", { level: 3 })
            ? "h3"
            : ed.isActive("heading", { level: 4 })
              ? "h4"
              : "p",
        align: ["center", "right", "justify"].find((a) => ed.isActive({ textAlign: a })) || "left",
        color: ed.getAttributes("textStyle").color || "",
        highlight: ed.getAttributes("highlight").color || "",
        spacerSize: ed.isActive("spacer") ? ed.getAttributes("spacer").size || "md" : "",
        dividerVariant: ed.isActive("horizontalRule") ? ed.getAttributes("horizontalRule").variant || "line" : "",
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
        words: ed.storage.characterCount?.words?.() ?? 0,
        chars: ed.storage.characterCount?.characters?.() ?? 0,
      };
    },
  });

  if (!editor) return null;
  const chain = () => editor.chain().focus();

  const setLink = () => {
    const prev = editor.getAttributes("link").href || "";
    const url = window.prompt("Link URL", prev || "https://");
    if (url === null) return;
    if (!url.trim()) {
      chain().extendMarkRange("link").unsetLink().run();
      return;
    }
    chain().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };

  const deleteSelectedNode = () => chain().deleteSelection().run();

  return (
    <div
      className={cn(
        "flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm",
        "focus-within:border-primary/40 focus-within:ring-4 focus-within:ring-primary/10",
        fullscreen && "fixed inset-3 z-[80] shadow-2xl sm:inset-6",
      )}
    >
      {/* Toolbar */}
      <div
        role="toolbar"
        aria-label="Formatting"
        className={cn(
          "sticky z-20 flex flex-wrap items-center gap-0.5 rounded-t-2xl border-b border-slate-200 bg-slate-50/95 px-2 py-1.5 backdrop-blur",
          fullscreen ? "top-0" : "top-[68px]",
        )}
      >
        <ToolbarButton label="Undo (Ctrl+Z)" disabled={!s.canUndo} onClick={() => chain().undo().run()}>
          <Undo2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Redo (Ctrl+Y)" disabled={!s.canRedo} onClick={() => chain().redo().run()}>
          <Redo2 className="h-4 w-4" />
        </ToolbarButton>
        <Divide />

        <select
          aria-label="Text style"
          title="Text style of the current line"
          data-testid="select-editor-block"
          className={cn(selectClass, "w-[118px]")}
          value={s.block}
          onChange={(e) => setBlockType(editor, e.target.value)}
        >
          <option value="p">Paragraph</option>
          <option value="h2">Heading 1</option>
          <option value="h3">Heading 2</option>
          <option value="h4">Heading 3</option>
        </select>
        <Divide />

        <ToolbarButton label="Bold (Ctrl+B)" active={s.bold} onClick={() => chain().toggleBold().run()}>
          <Bold className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Italic (Ctrl+I)" active={s.italic} onClick={() => chain().toggleItalic().run()}>
          <Italic className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Underline (Ctrl+U)" active={s.underline} onClick={() => chain().toggleUnderline().run()}>
          <UnderlineIcon className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Strikethrough" active={s.strike} onClick={() => chain().toggleStrike().run()}>
          <Strikethrough className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Inline code" active={s.code} onClick={() => chain().toggleCode().run()}>
          <Code className="h-4 w-4" />
        </ToolbarButton>
        <SwatchMenu
          icon={Baseline}
          label="Text colour"
          colors={TEXT_COLORS}
          current={s.color}
          onPick={(c) => chain().setColor(c).run()}
          onClear={() => chain().unsetColor().run()}
          clearLabel="Default colour"
        />
        <SwatchMenu
          icon={Highlighter}
          label="Highlight"
          colors={HIGHLIGHTS}
          current={s.highlight}
          onPick={(c) => chain().setHighlight({ color: c }).run()}
          onClear={() => chain().unsetHighlight().run()}
          clearLabel="No highlight"
        />
        <Divide />

        <ToolbarButton label="Align left" active={s.align === "left"} onClick={() => chain().setTextAlign("left").run()}>
          <AlignLeft className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Align centre" active={s.align === "center"} onClick={() => chain().setTextAlign("center").run()}>
          <AlignCenter className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Align right" active={s.align === "right"} onClick={() => chain().setTextAlign("right").run()}>
          <AlignRight className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Justify" active={s.align === "justify"} onClick={() => chain().setTextAlign("justify").run()}>
          <AlignJustify className="h-4 w-4" />
        </ToolbarButton>
        <Divide />

        <ToolbarButton label="Bulleted list" active={s.bullet} onClick={() => chain().toggleBulletList().run()}>
          <List className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Numbered list" active={s.ordered} onClick={() => chain().toggleOrderedList().run()}>
          <ListOrdered className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Quote" active={s.quote} onClick={() => chain().toggleBlockquote().run()}>
          <Quote className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label={s.callout ? "Remove note box" : "Note box"}
          active={!!s.callout}
          onClick={() => (s.callout ? chain().unsetCallout().run() : chain().setCallout("info").run())}
        >
          <Info className="h-4 w-4" />
        </ToolbarButton>
        <Divide />

        <ToolbarButton label="Add link (Ctrl+K)" active={s.link} onClick={setLink}>
          <Link2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Remove link" disabled={!s.link} onClick={() => chain().extendMarkRange("link").unsetLink().run()}>
          <Link2Off className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton label="Clear formatting" onClick={() => chain().unsetAllMarks().clearNodes().run()}>
          <RemoveFormatting className="h-4 w-4" />
        </ToolbarButton>
        <Divide />

        <div className="relative" ref={insertMenu.ref}>
          <button
            type="button"
            data-testid="button-editor-insert"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insertMenu.setOpen((o) => !o)}
            className={cn(
              "inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-sm font-medium transition-colors",
              insertMenu.open
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
            )}
          >
            <Plus className="h-4 w-4" /> Insert <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </button>
          {insertMenu.open ? (
            <BlockMenu
              className="absolute right-0 top-10 max-h-[26rem]"
              items={BLOCK_ITEMS}
              onPick={(item) => {
                insertMenu.setOpen(false);
                item.run(editor);
              }}
            />
          ) : null}
        </div>

        <div className="ml-auto">
          <ToolbarButton label={fullscreen ? "Exit full screen (Esc)" : "Full screen"} onClick={() => setFullscreen((f) => !f)}>
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </ToolbarButton>
        </div>
      </div>

      {/* "+" on empty lines: types "/" which opens the block menu */}
      <FloatingMenu
        editor={editor}
        pluginKey="blockPlus"
        options={{ placement: "left", offset: 14 }}
        shouldShow={({ editor: ed, state }) => {
          const { $from, empty } = state.selection;
          return (
            ed.isFocused &&
            empty &&
            $from.parent.type.name === "paragraph" &&
            $from.parent.content.size === 0 &&
            $from.depth === 1
          );
        }}
      >
        <button
          type="button"
          title="Add a block"
          aria-label="Add a block"
          data-testid="button-editor-plus"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => chain().insertContent("/").run()}
          className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-primary/40 hover:text-primary"
        >
          <Plus className="h-4 w-4" />
        </button>
      </FloatingMenu>

      {/* Toolbar over selected text */}
      <BubbleMenu
        editor={editor}
        pluginKey="textBubble"
        options={{ placement: "top", offset: 8 }}
        shouldShow={({ editor: ed, state }) => {
          const sel = state.selection;
          if (sel.empty || sel instanceof NodeSelection) return false;
          return ed.isEditable && state.doc.textBetween(sel.from, sel.to).trim().length > 0;
        }}
      >
        <FloatBar>
          <ChipButton label="Paragraph" active={s.block === "p"} onClick={() => setBlockType(editor, "p")}>
            Text
          </ChipButton>
          <ChipButton label="Heading 1" active={s.block === "h2"} onClick={() => setBlockType(editor, "h2")}>
            H1
          </ChipButton>
          <ChipButton label="Heading 2" active={s.block === "h3"} onClick={() => setBlockType(editor, "h3")}>
            H2
          </ChipButton>
          <Divide />
          <ToolbarButton label="Bold" active={s.bold} onClick={() => chain().toggleBold().run()}>
            <Bold className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton label="Italic" active={s.italic} onClick={() => chain().toggleItalic().run()}>
            <Italic className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton label="Underline" active={s.underline} onClick={() => chain().toggleUnderline().run()}>
            <UnderlineIcon className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton label="Strikethrough" active={s.strike} onClick={() => chain().toggleStrike().run()}>
            <Strikethrough className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton label="Highlight" active={!!s.highlight} onClick={() => chain().toggleHighlight({ color: HIGHLIGHTS[0] }).run()}>
            <Highlighter className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton label="Link" active={s.link} onClick={setLink}>
            <Link2 className="h-4 w-4" />
          </ToolbarButton>
        </FloatBar>
      </BubbleMenu>

      {/* Spacer controls */}
      <BubbleMenu
        editor={editor}
        pluginKey="spacerBubble"
        options={{ placement: "top", offset: 6 }}
        shouldShow={({ editor: ed }) => ed.isActive("spacer")}
      >
        <FloatBar>
          <span className="px-2 text-xs font-medium text-slate-500">Space</span>
          {[
            ["sm", "Small"],
            ["md", "Medium"],
            ["lg", "Large"],
          ].map(([v, l]) => (
            <ChipButton key={v} label={l} active={s.spacerSize === v} onClick={() => chain().updateAttributes("spacer", { size: v }).run()}>
              {l}
            </ChipButton>
          ))}
          <Divide />
          <ToolbarButton label="Remove space" onClick={deleteSelectedNode} className="text-red-500 hover:text-red-600">
            <Trash2 className="h-4 w-4" />
          </ToolbarButton>
        </FloatBar>
      </BubbleMenu>

      {/* Divider controls */}
      <BubbleMenu
        editor={editor}
        pluginKey="dividerBubble"
        options={{ placement: "top", offset: 6 }}
        shouldShow={({ editor: ed }) => ed.isActive("horizontalRule")}
      >
        <FloatBar>
          <span className="px-2 text-xs font-medium text-slate-500">Divider</span>
          {[
            ["line", "Line"],
            ["short", "Short"],
            ["dots", "Dots"],
            ["thick", "Thick"],
          ].map(([v, l]) => (
            <ChipButton
              key={v}
              label={l}
              active={s.dividerVariant === v}
              onClick={() => chain().updateAttributes("horizontalRule", { variant: v }).run()}
            >
              {l}
            </ChipButton>
          ))}
          <Divide />
          <ToolbarButton label="Remove divider" onClick={deleteSelectedNode} className="text-red-500 hover:text-red-600">
            <Trash2 className="h-4 w-4" />
          </ToolbarButton>
        </FloatBar>
      </BubbleMenu>

      {/* Writing surface */}
      <div
        className={cn("cursor-text px-6 py-8 sm:px-14", fullscreen && "flex-1 overflow-y-auto")}
        style={fullscreen ? undefined : { minHeight }}
        onClick={(e) => {
          if (e.target === e.currentTarget) editor.chain().focus("end").run();
        }}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            setLink();
          }
        }}
      >
        <div className="mx-auto max-w-3xl">
          <EditorContent editor={editor} />
        </div>
      </div>

      {/* Slash command menu */}
      {slash ? (
        <BlockMenu
          className="fixed"
          style={{
            left: Math.min(slash.left, window.innerWidth - 300),
            top: slash.top + 330 > window.innerHeight ? Math.max(slash.top - 360, 8) : slash.top,
          }}
          items={slashItems}
          activeIndex={slashIndex}
          onHover={setSlashIndex}
          onPick={(item) => runSlashItem(editor, item)}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-2xl border-t border-slate-200 bg-slate-50 px-4 py-1.5 text-xs text-slate-500">
        <span>
          <kbd className="rounded border border-slate-300 bg-white px-1">/</kbd> blocks ·{" "}
          <kbd className="rounded border border-slate-300 bg-white px-1">Enter</kbd> new paragraph ·{" "}
          <kbd className="rounded border border-slate-300 bg-white px-1">Shift+Enter</kbd> line break · select text for quick formatting
        </span>
        <span data-testid="text-editor-wordcount">
          {s.words} words · {s.chars} characters
        </span>
      </div>
    </div>
  );
}
