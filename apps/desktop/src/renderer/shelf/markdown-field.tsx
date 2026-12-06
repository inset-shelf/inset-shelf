import { cn } from "@inset/ui/lib/utils";
import { Placeholder } from "@tiptap/extensions";
import { Editor, EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useImperativeHandle, useRef } from "react";
import type { Ref } from "react";

import { NOTE_EXTENSIONS, noteMarkdown, storedNote } from "./note-markdown";
import type { OpenedNote } from "./note-markdown";

/** The editor that has the keyboard, so the menu bar's Undo and Redo reach its own history. */
let focusedEditor: Editor | null = null;

export const editorWithFocus = (): Editor | null => focusedEditor;

/** Gives `element` the keyboard. A note field gets its caret back with it: focus alone leaves the caret at the start until the editor catches up. */
export const focusKeepingCaret = (element: HTMLElement): void => {
  // Tiptap hangs its editor on the element it edits.
  if ("editor" in element && element.editor instanceof Editor) {
    element.editor.view.focus();
  } else {
    element.focus({ preventScroll: true });
  }
};

/** What a note field does with the keys a plain field would not. */
export interface MarkdownFieldKeys {
  /** Return, or ⌘↩: the note is done. */
  readonly onSubmit: (markdown: string) => void;
  /** Escape. */
  readonly onEscape: (markdown: string) => void;
  /** ↑ in an empty field. */
  readonly onLeaveUp?: () => void;
  /** Backspace with the caret at the very start: what sits before the field (a section chip) goes. */
  readonly onBackspaceAtStart?: (() => void) | undefined;
}

/** A point on screen, in CSS pixels: where a click asked for the caret. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface MarkdownFieldHandle {
  readonly focus: () => void;
  /** The editable element, to tell whether it has focus. */
  readonly element: () => HTMLElement | null;
  /** Where the caret is on screen, or null while the editor has no selection to measure. */
  readonly caretRect?: () => DOMRect | null;
  /** Saves the note as Enter in it would, so the fields beside it share its save key. */
  readonly submit?: () => void;
}

/**
 * Every Markdown shortcut but "# ", for the note field: there "# Name" makes
 * a section, so it must not turn into a bold heading as it is typed.
 */
const RULES_WITHOUT_HEADINGS = [
  "blockquote",
  "bold",
  "bulletList",
  "code",
  "codeBlock",
  "horizontalRule",
  "italic",
  "orderedList",
  "strike",
];

const isInside = (editor: Editor, node: string): boolean =>
  editor.isActive(node);

/** Backspace at the start of the note, with nothing selected, hands over to `act`; true when it did. */
const backspaceAtStart = (
  editor: Editor,
  event: KeyboardEvent,
  act: (() => void) | undefined
): boolean => {
  const { selection } = editor.state;

  if (
    act === undefined ||
    event.key !== "Backspace" ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    !selection.empty ||
    selection.from > 1
  ) {
    return false;
  }

  act();

  return true;
};

/** The editable element's attributes: a multi-line text box, and in an input group its control. */
const fieldAttributes = (
  ariaLabel: string,
  className: string | undefined,
  controlSlot: boolean,
  ariaDescribedBy: string | undefined
) => {
  const base = {
    "aria-label": ariaLabel,
    "aria-multiline": "true",
    class: cn("shelf-editor outline-none", className),
    role: "textbox",
  };

  const attributes =
    ariaDescribedBy === undefined
      ? base
      : { ...base, "aria-describedby": ariaDescribedBy };

  return controlSlot
    ? { ...attributes, "data-slot": "input-group-control" }
    : attributes;
};

/**
 * A field that fits shows whole and returns true. A taller one keeps its
 * first line where it is when that shows, else its item's top comes into
 * view, and returns false so the caret can sit at the visible start.
 */
const revealField = (field: HTMLElement): boolean => {
  const list = field.closest<HTMLElement>(".shelf-list, [data-details-view]");
  const box = field.getBoundingClientRect();
  const view = list?.getBoundingClientRect();

  if (view === undefined || box.height <= view.height) {
    field.scrollIntoView({ block: "nearest" });

    return true;
  }

  if (box.top < view.top || box.top > view.bottom - 24) {
    (field.closest<HTMLElement>("[data-item-id]") ?? field).scrollIntoView({
      block: "start",
    });
  }

  return false;
};

/**
 * A note field that formats Markdown as it is typed: **bold**, *italic*,
 * `code`, lists, quotes and headings show at once, and pasted formatting is
 * kept. It still reads and writes Markdown, so notes are stored as before.
 */
export const MarkdownField = ({
  ariaDescribedBy,
  ariaLabel,
  autoFocus = false,
  caretAt = null,
  className,
  controlSlot = false,
  followValue = true,
  headingRules = true,
  keys,
  onBlur,
  onChange,
  placeholder,
  ref,
  value,
}: {
  /** Markdown; the field follows it when it changes from outside, such as after a note is added. */
  readonly value: string;
  readonly onChange: (markdown: string) => void;
  readonly keys: MarkdownFieldKeys;
  readonly ariaLabel: string;
  /** The id of what describes the field, such as the keys it answers. */
  readonly ariaDescribedBy?: string;
  readonly placeholder?: string;
  readonly autoFocus?: boolean;
  /** With autoFocus: the caret goes to the words under this point, where the user clicked, instead of the end. */
  readonly caretAt?: ScreenPoint | null;
  readonly className?: string;
  /** In an input group, the field is its control, which draws the group's focus ring. */
  readonly controlSlot?: boolean;
  /** Whether "# " turns a line into a heading as it is typed. */
  readonly headingRules?: boolean;
  /** False: `value` only starts the field, and a later one (main's echo of the edit) leaves what is typed alone. */
  readonly followValue?: boolean;
  /** With where focus is going, if anywhere in the page. */
  readonly onBlur?: (markdown: string, next: EventTarget | null) => void;
  readonly ref?: Ref<MarkdownFieldHandle>;
}) => {
  // ProseMirror's key handler is set up once; it reads the newest callbacks from here.
  const latest = useRef({ keys, onBlur, onChange });
  const emitted = useRef(value);
  const editorRef = useRef<Editor | null>(null);
  // The note as the field opened it, or as it was last set from outside.
  const opened = useRef<OpenedNote | null>(null);

  const toMarkdown = (current: Editor): string =>
    opened.current === null
      ? noteMarkdown(current.getJSON())
      : storedNote(opened.current, current.state.doc, current.getJSON());

  useEffect(() => {
    latest.current = { keys, onBlur, onChange };
  });

  const editor = useEditor({
    // Focused below without scrolling to the caret, which ends a long note off screen.
    autofocus: false,
    content: value,
    contentType: "markdown",
    enableInputRules: headingRules ? true : RULES_WITHOUT_HEADINGS,
    editorProps: {
      attributes: fieldAttributes(
        ariaLabel,
        className,
        controlSlot,
        ariaDescribedBy
      ),
      handleDOMEvents: {
        // Files are the window's to add or attach. The editor would take their name or address as words and mark the drop handled, so the window would skip it.
        drop: (_view, event) =>
          event.dataTransfer?.types.includes("Files") === true,
      },
      handleKeyDown: (_view, event) => {
        const { current } = editorRef;

        if (current === null || event.isComposing) {
          return false;
        }

        const { keys: handlers } = latest.current;

        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          handlers.onSubmit(toMarkdown(current));

          return true;
        }

        if (event.key === "Enter" && event.shiftKey) {
          // A new item in a list, a new line in code, else a new paragraph, so "- " or "> " can start one.
          if (isInside(current, "listItem")) {
            // On an empty item it leaves the list, as in any editor.
            return current.state.selection.$from.parent.content.size === 0
              ? current.commands.liftListItem("listItem")
              : current.commands.splitListItem("listItem");
          }

          return isInside(current, "codeBlock")
            ? false
            : current.commands.splitBlock();
        }

        if (event.key === "Enter" && !isInside(current, "codeBlock")) {
          handlers.onSubmit(toMarkdown(current));

          return true;
        }

        if (event.key === "Escape") {
          handlers.onEscape(toMarkdown(current));

          return true;
        }

        if (
          event.key === "ArrowUp" &&
          current.isEmpty &&
          handlers.onLeaveUp !== undefined
        ) {
          handlers.onLeaveUp();

          return true;
        }

        return backspaceAtStart(current, event, handlers.onBackspaceAtStart);
      },
    },
    extensions: [
      ...NOTE_EXTENSIONS,
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    onCreate: ({ editor: current }) => {
      opened.current = { doc: current.state.doc, markdown: value };
    },
    onBlur: ({ editor: current, event }) => {
      if (focusedEditor === current) {
        focusedEditor = null;
      }

      latest.current.onBlur?.(toMarkdown(current), event.relatedTarget);
    },
    onFocus: ({ editor: current }) => {
      focusedEditor = current;
    },
    onUpdate: ({ editor: current }) => {
      const markdown = toMarkdown(current);

      emitted.current = markdown;
      latest.current.onChange(markdown);
    },
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // Opened for typing by key, a note that fits puts the caret at the end; a taller one keeps its start and caret in view.
  useEffect(() => {
    if (!autoFocus || caretAt !== null || editor === null) {
      return;
    }

    const fits = revealField(editor.view.dom);

    editor.commands.focus(fits ? "end" : "start", { scrollIntoView: false });
  }, [autoFocus, caretAt, editor]);

  // Placed once the words are laid out where the read text was, so the point lands on the same word.
  const placed = useRef(false);

  useEffect(() => {
    if (!autoFocus || caretAt === null || editor === null || placed.current) {
      return;
    }

    placed.current = true;
    requestAnimationFrame(() => {
      const at = editor.view.posAtCoords({ left: caretAt.x, top: caretAt.y });

      editor
        .chain()
        .focus()
        .setTextSelection(at?.pos ?? editor.state.doc.content.size)
        .run();
    });
  }, [autoFocus, caretAt, editor]);

  // The value set from outside (cleared after adding a note) replaces what is typed.
  useEffect(() => {
    if (followValue && editor !== null && value !== emitted.current) {
      emitted.current = value;
      editor.commands.setContent(value, { contentType: "markdown" });
      opened.current = { doc: editor.state.doc, markdown: value };
    }
  }, [editor, followValue, value]);

  useImperativeHandle(
    ref,
    () => ({
      caretRect: () => {
        if (editor === null || editor === undefined || editor.isDestroyed) {
          return null;
        }

        try {
          const { bottom, left, right, top } = editor.view.coordsAtPos(
            editor.state.selection.head
          );

          return new DOMRect(
            left,
            top,
            Math.max(right - left, 1),
            bottom - top
          );
        } catch {
          return null;
        }
      },
      element: () => editor?.view.dom ?? null,
      focus: () => {
        editor?.commands.focus("end");
      },
      submit: () => {
        if (editor !== null && editor !== undefined && !editor.isDestroyed) {
          latest.current.keys.onSubmit(toMarkdown(editor));
        }
      },
    }),
    [editor]
  );

  return <EditorContent className="min-w-0 flex-1" editor={editor} />;
};
