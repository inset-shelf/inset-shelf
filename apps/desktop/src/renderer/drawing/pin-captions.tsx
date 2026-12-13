import { cn } from "@inset/ui/lib/utils";
import { PIN_LABEL_MAX } from "@shared/shelf";
import { useEffect, useEffectEvent, useRef } from "react";

import { Textarea } from "@/components/ui/textarea";
import { PinGlyph } from "@/shared/pin-marker";

/** One pin as the list shows it: its place among the marks and its caption. */
export interface CaptionedPin {
  readonly markIndex: number;
  readonly label: string;
}

/** Marks the list, so the editor knows a caption has the keyboard and leaves Undo to it. */
export const PIN_CAPTIONS_ATTRIBUTE = "data-pin-captions";

/** A caption field in the list has focus: its own Undo, not the drawing's, answers the menu. */
export const isCaptionField = (element: Element | null): boolean =>
  element instanceof HTMLTextAreaElement &&
  element.closest(`[${PIN_CAPTIONS_ATTRIBUTE}]`) !== null;

const CaptionRow = ({
  focusSeq,
  label,
  locked,
  number,
  onChange,
  onDone,
  onFocus,
  selected,
}: {
  readonly label: string;
  readonly number: number;
  readonly selected: boolean;
  readonly locked: boolean;
  /** Changes when the selected pin's caption takes the keyboard (↩ on the page). */
  readonly focusSeq: number;
  readonly onChange: (label: string) => void;
  readonly onFocus: () => void;
  readonly onDone: () => void;
}) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  const takeFocus = useEffectEvent(() => {
    if (selected) {
      ref.current?.focus({ preventScroll: true });
      ref.current?.select();
    }
  });

  // The ↩ this row has already answered: a row that mounts later, for a new pin, never answers an earlier one.
  const answered = useRef(focusSeq);

  // Only a new ↩ moves focus here, not the pin becoming selected: the page keeps its keys until then.
  useEffect(() => {
    if (focusSeq !== answered.current) {
      answered.current = focusSeq;
      takeFocus();
    }
  }, [focusSeq]);

  // The selected pin's row comes into view, as a list's highlight does.
  useEffect(() => {
    if (selected) {
      ref.current?.scrollIntoView({ block: "nearest" });
    }
  }, [selected]);

  return (
    <li
      className={cn(
        "flex items-start gap-2 rounded-md px-1 py-0.5",
        selected && "bg-accent text-accent-foreground"
      )}
    >
      {/* The pin sits beside a caption's first line (h-7, a one-line field's height), however many lines it wraps to. */}
      <span className="flex h-7 shrink-0 items-center">
        <PinGlyph height={18} number={number} />
      </span>
      <Textarea
        aria-label={`Caption for pin ${number}`}
        maxLength={PIN_LABEL_MAX}
        onChange={(event) => {
          // A caption is one line, even when a pasted text has breaks.
          onChange(event.target.value.replaceAll(/\s*\n\s*/gu, " "));
        }}
        onFocus={onFocus}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) {
            return;
          }

          // Return and Escape give the keyboard back to the page, the pin still selected; ⌘↩ still saves.
          if (
            event.key === "Escape" ||
            (event.key === "Enter" && !event.metaKey && !event.ctrlKey)
          ) {
            event.preventDefault();
            onDone();
          }
        }}
        placeholder={`What pin ${number} marks`}
        readOnly={locked}
        ref={ref}
        rows={1}
        spellCheck={false}
        value={label}
        variant="inPlace"
      />
    </li>
  );
};

/**
 * The pins' captions beside the page, in number order, each typed in place:
 * the same "1 · caption" list details shows under a picture. Picking a
 * caption selects its pin, and ↩ on a selected pin types its caption. Only
 * the numbers go into copies of the picture; the captions stay with the item.
 */
export const PinCaptions = ({
  focusSeq,
  locked,
  onCaption,
  onDone,
  onFocusPin,
  pins,
  selectedMark,
}: {
  readonly pins: readonly CaptionedPin[];
  /** The mark selected alone, if any: its row is highlighted. */
  readonly selectedMark: number | null;
  readonly locked: boolean;
  readonly focusSeq: number;
  readonly onCaption: (markIndex: number, label: string) => void;
  /** A caption took the keyboard: its pin becomes the selection, without taking focus back. */
  readonly onFocusPin: (markIndex: number) => void;
  /** Return or Escape in a caption: the page takes the keyboard back. */
  readonly onDone: () => void;
}) =>
  pins.length === 0 ? null : (
    <aside
      aria-label="Pin captions"
      className="bg-background flex w-64 shrink-0 flex-col border-l"
      {...{ [PIN_CAPTIONS_ATTRIBUTE]: "" }}
    >
      <h2 className="text-muted-foreground shrink-0 px-3 pt-3 pb-1 text-xs font-medium">
        Pins
      </h2>
      {/* Ends above the toolbar, which is centred on the whole window. */}
      <ol className="mb-16 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2">
        {pins.map((pin, index) => (
          <CaptionRow
            focusSeq={focusSeq}
            // oxlint-disable-next-line react/no-array-index-key -- a pin has no id: its number names it, as on the page.
            key={index}
            label={pin.label}
            locked={locked}
            number={index + 1}
            onChange={(label) => {
              onCaption(pin.markIndex, label);
            }}
            onDone={onDone}
            onFocus={() => {
              onFocusPin(pin.markIndex);
            }}
            selected={selectedMark === pin.markIndex}
          />
        ))}
      </ol>
    </aside>
  );
