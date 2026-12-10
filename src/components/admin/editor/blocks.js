import { Node, mergeAttributes } from "@tiptap/core";
import { HorizontalRule } from "@tiptap/extension-horizontal-rule";

export const DIVIDER_VARIANTS = ["line", "dots", "thick", "short"];
export const SPACER_SIZES = ["sm", "md", "lg"];
export const CALLOUT_TONES = ["info", "success", "warning"];

/** Section divider with a style: line, dots (· · ·), thick bar or short centred rule. */
export const Divider = HorizontalRule.extend({
  addAttributes() {
    return {
      variant: {
        default: "line",
        parseHTML: (el) => {
          const v = el.getAttribute("data-variant");
          return DIVIDER_VARIANTS.includes(v) ? v : "line";
        },
        renderHTML: (attrs) => ({ "data-variant": attrs.variant || "line" }),
      },
    };
  },
});

/** Empty vertical space between sections. */
export const Spacer = Node.create({
  name: "spacer",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      size: {
        default: "md",
        parseHTML: (el) => {
          const v = el.getAttribute("data-spacer");
          return SPACER_SIZES.includes(v) ? v : "md";
        },
        renderHTML: (attrs) => ({ "data-spacer": attrs.size || "md" }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-spacer]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { class: "blog-spacer" })];
  },

  addCommands() {
    return {
      insertSpacer:
        (size = "md") =>
        ({ commands }) =>
          commands.insertContent([{ type: this.name, attrs: { size } }, { type: "paragraph" }]),
    };
  },
});

/** Highlighted box for notes, tips and warnings. */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "paragraph+",
  defining: true,

  addAttributes() {
    return {
      tone: {
        default: "info",
        parseHTML: (el) => {
          const v = el.getAttribute("data-callout");
          return CALLOUT_TONES.includes(v) ? v : "info";
        },
        renderHTML: (attrs) => ({ "data-callout": attrs.tone || "info" }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { class: "blog-callout" }), 0];
  },

  addCommands() {
    return {
      setCallout:
        (tone = "info") =>
        ({ editor, commands }) => {
          if (editor.isActive(this.name)) return commands.updateAttributes(this.name, { tone });
          return commands.wrapIn(this.name, { tone });
        },
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
    };
  },

  addKeyboardShortcuts() {
    return {
      // Backspace at the very start of an empty callout removes the box.
      Backspace: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || !editor.isActive(this.name)) return false;
        if ($from.parentOffset !== 0 || $from.parent.textContent.length) return false;
        return editor.commands.lift(this.name);
      },
    };
  },
});
