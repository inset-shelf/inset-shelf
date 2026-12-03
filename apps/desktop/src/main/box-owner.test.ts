import { describe, expect, it } from "vite-plus/test";

import { askInFront } from "./box-owner";
import type { BoxDesk } from "./box-owner";

type Front = "File Explorer" | "owner";

/**
 * Windows as a native box meets it: a program may take the foreground only
 * when the last input was its own, a box has the keyboard only when its
 * owner had it, and a box that closes leaves the keyboard with its owner.
 */
const desktop = () => {
  let front: Front = "File Explorer";
  let lastInputOurs = false;
  let owners = 0;
  let boxHadKeys: boolean | null = null;

  const desk: BoxDesk<"owner"> = {
    close: () => {
      owners -= 1;

      if (front === "owner") {
        front = "File Explorer";
      }
    },
    nudge: () => {
      lastInputOurs = true;
    },
    open: () => {
      owners += 1;

      if (lastInputOurs) {
        front = "owner";
      }

      return "owner";
    },
  };

  return {
    answer: (saved: boolean) => async (owner: Front) => {
      await Promise.resolve();
      boxHadKeys = front === owner;
      front = owner;

      return saved;
    },
    boxHadKeys: () => boxHadKeys,
    desk,
    front: () => front,
    owners: () => owners,
    unanswered: async (owner: Front) => {
      await Promise.resolve();
      front = owner;

      throw new Error("The box could not show.");
    },
  };
};

describe(askInFront, () => {
  it("opens the box over a window that has the keyboard, so Return and Esc reach the box", async () => {
    const windows = desktop();

    await askInFront(windows.desk, windows.answer(true));

    expect(windows.boxHadKeys()).toBeTruthy();
  });

  it.each([true, false])(
    "gives the answer %s on, the keyboard back to the app the user was in, and leaves no window behind",
    async (saved) => {
      const windows = desktop();

      const answer = await askInFront(windows.desk, windows.answer(saved));

      expect({
        answer,
        front: windows.front(),
        owners: windows.owners(),
      }).toStrictEqual({ answer: saved, front: "File Explorer", owners: 0 });
    }
  );

  it("gives the keyboard back and leaves no window behind when the box cannot show", async () => {
    const windows = desktop();

    await expect(askInFront(windows.desk, windows.unanswered)).rejects.toThrow(
      "The box could not show."
    );
    expect({
      front: windows.front(),
      owners: windows.owners(),
    }).toStrictEqual({ front: "File Explorer", owners: 0 });
  });
});
