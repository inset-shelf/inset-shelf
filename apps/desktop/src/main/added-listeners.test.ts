import { EventEmitter } from "node:events";

import { describe, expect, it } from "vite-plus/test";

import { listenersAddedBy } from "./added-listeners";

/** Squirrel and electron-updater 6.8.11's macOS quitAndInstall, as far as its listeners go. */
const macUpdater = () => {
  // oxlint-disable-next-line unicorn/prefer-event-target -- Electron's autoUpdater is an EventEmitter.
  const squirrel = new EventEmitter();
  let installs = 0;

  squirrel.on("update-downloaded", () => {
    // electron-updater's own lasting listener, added when it starts.
  });

  return {
    installs: () => installs,
    quitAndInstall: () => {
      squirrel.on("update-downloaded", () => {
        installs += 1;
      });
    },
    squirrel,
  };
};

describe(listenersAddedBy, () => {
  it("installs once after a rejected restart and a retry", () => {
    const updater = macUpdater();

    const retire = listenersAddedBy(
      updater.squirrel,
      "update-downloaded",
      updater.quitAndInstall
    );

    // Squirrel rejects the first attempt.
    retire();

    listenersAddedBy(
      updater.squirrel,
      "update-downloaded",
      updater.quitAndInstall
    );
    updater.squirrel.emit("update-downloaded");

    expect(updater.installs()).toBe(1);
  });

  it("leaves the listeners that were there before", () => {
    const updater = macUpdater();
    const before = updater.squirrel.listenerCount("update-downloaded");

    listenersAddedBy(
      updater.squirrel,
      "update-downloaded",
      updater.quitAndInstall
    )();

    expect(updater.squirrel.listenerCount("update-downloaded")).toBe(before);
  });
});
