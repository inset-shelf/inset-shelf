/** The range a text field reports; both null where the field's type has none to report. */
export interface FieldRange {
  readonly selectionStart: number | null;
  readonly selectionEnd: number | null;
}

/**
 * Whether Edit › Copy would copy anything where the keyboard is. An input
 * or a textarea keeps its own range, which the page's selection doesn't
 * show; a note field and the words on the page are the page's selection.
 * A caret alone copies nothing, and main counts every field copy it is told
 * of as the newest, so it must not be told of that one.
 */
export const hasWordsToCopy = (
  field: FieldRange | null,
  page: { readonly isCollapsed: boolean } | null
): boolean => {
  if (field === null) {
    return page?.isCollapsed === false;
  }

  return (
    field.selectionStart === null || field.selectionStart !== field.selectionEnd
  );
};
