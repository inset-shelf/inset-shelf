import type { EventEmitter } from "node:events";

/**
 * Runs `task` and returns a function that removes every `event` listener `task` added to `emitter`.
 * electron-updater's macOS quitAndInstall adds a lasting `update-downloaded` listener that installs; when
 * Squirrel rejects the update, that listener stays, and a later Restart would install once per attempt.
 */
export const listenersAddedBy = (
  emitter: EventEmitter,
  event: string,
  task: () => void
): (() => void) => {
  const added: ((...args: unknown[]) => void)[] = [];

  const note = (
    name: string | symbol,
    listener: (...args: unknown[]) => void
  ): void => {
    if (name === event) {
      added.push(listener);
    }
  };

  emitter.on("newListener", note);

  try {
    task();
  } finally {
    emitter.removeListener("newListener", note);
  }

  return () => {
    for (const listener of added) {
      emitter.removeListener(event, listener);
    }
  };
};
