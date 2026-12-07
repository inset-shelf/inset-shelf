import type { CaptureView } from "@shared/contracts";
import { SectionIdSchema } from "@shared/shelf";
import { describe, expect, it } from "vite-plus/test";

import { refreshedCaptureView } from "./capture-view";

const INBOX = SectionIdSchema.parse("00000000-0000-4000-8000-000000000001");
const PROJECT = SectionIdSchema.parse("00000000-0000-4000-8000-000000000002");

const SECTIONS = [
  { id: INBOX, name: "Inbox" },
  { id: PROJECT, name: "Project" },
];

const KEYS = {
  attachFiles: null,
  description: null,
  due: null,
  newDrawing: null,
  newWindowLink: null,
  steps: null,
  takeScreenshot: null,
  toggleShelf: null,
};

const open: CaptureView = {
  activeSectionId: PROJECT,
  sections: SECTIONS,
  selection: null,
  seq: 1,
  shortcuts: KEYS,
};

describe(refreshedCaptureView, () => {
  it("follows the shelf's default section for a new note", () => {
    expect(
      refreshedCaptureView(open, {
        edited: undefined,
        fresh: { activeSectionId: INBOX, sections: SECTIONS },
        shortcuts: KEYS,
      }).activeSectionId
    ).toBe(INBOX);
  });

  it("keeps a saved item's own section when the shelf's default changes, so picking the default moves it", () => {
    const view = refreshedCaptureView(
      { ...open, editing: "Saved to Project" },
      {
        edited: PROJECT,
        fresh: { activeSectionId: INBOX, sections: SECTIONS },
        shortcuts: KEYS,
      }
    );

    expect(view.activeSectionId).toBe(PROJECT);
    expect(view.editing).toBe("Saved to Project");
  });

  it("takes the fresh sections and keys", () => {
    const renamed = [{ id: INBOX, name: "Today" }];
    const keys = { ...KEYS, due: "CommandOrControl+Shift+D" };

    const view = refreshedCaptureView(open, {
      edited: undefined,
      fresh: { activeSectionId: INBOX, sections: renamed },
      shortcuts: keys,
    });

    expect(view.sections).toStrictEqual(renamed);
    expect(view.shortcuts).toStrictEqual(keys);
  });
});
