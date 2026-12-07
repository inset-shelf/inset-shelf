import type {
  AddMenuShortcuts,
  CaptureView,
  SectionSummary,
} from "@shared/contracts";
import type { SectionId } from "@shared/shelf";

/**
 * Quick Capture's open view after the shelf changed: its sections and keys as they are now. A new
 * note opens on the shelf's default section; a saved item opened by "Write a note on the last
 * capture" stays on its own section, so a pick of the shelf's default is a move.
 */
export const refreshedCaptureView = (
  view: CaptureView,
  next: {
    /** The section of the saved item being written on, while it is on the shelf. */
    readonly edited: SectionId | undefined;
    readonly fresh: {
      readonly activeSectionId: SectionId;
      readonly sections: readonly SectionSummary[];
    };
    readonly shortcuts: AddMenuShortcuts;
  }
): CaptureView => ({
  ...view,
  activeSectionId: next.edited ?? next.fresh.activeSectionId,
  sections: next.fresh.sections,
  shortcuts: next.shortcuts,
});
