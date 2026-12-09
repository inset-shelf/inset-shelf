import { onDisk } from "./on-disk";

/**
 * The copies of waiting pictures dragged out of Quick Capture. Another app takes them as files; the
 * shelf refuses them, as Save puts the picture there with its note. Each is known by where it is on
 * disk, as the card's drags are (shot-drop.ts): macOS can name a temp file under /var or /private/var.
 */
export const createCaptureDrags = () => {
  const files = new Set<string>();

  return {
    add: (file: string): void => {
      files.add(onDisk(file));
    },
    /** Every copy handed out, to remove at quit. */
    files: (): readonly string[] => [...files],
    /** Whether any of the dropped files is one of them. */
    holds: (paths: readonly string[]): boolean =>
      paths.some((each) => files.has(onDisk(each))),
  };
};
