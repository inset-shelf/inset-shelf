/** The keys a detail field reads: Enter's own, with the modifiers that change what it does. */
export interface DetailKey {
  readonly key: string;
  readonly shiftKey: boolean;
  readonly isComposing: boolean;
}

/**
 * What Enter does in Quick Capture's description and steps, the same as in its note: Enter (and
 * ⌘Enter / Ctrl+Enter) saves, ⇧Enter makes room for more. In the description that is a new line,
 * in the steps the next step. Every other key, and Enter while an input method composes, is the field's.
 */
export const detailEnter = (
  event: DetailKey,
  field: "description" | "step"
): "save" | "newLine" | "newStep" | null => {
  if (event.key !== "Enter" || event.isComposing) {
    return null;
  }

  if (!event.shiftKey) {
    return "save";
  }

  return field === "step" ? "newStep" : "newLine";
};
