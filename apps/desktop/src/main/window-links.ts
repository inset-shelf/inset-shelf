import { randomUUID } from "node:crypto";

import type { WindowCandidate } from "@shared/contracts";
import { WindowIdSchema } from "@shared/shelf";
import type { WindowRef } from "@shared/shelf";
import { appName, windowName } from "@shared/window-title";
import { desktopCapturer, systemPreferences } from "electron";
import type { DesktopCapturerSource } from "electron";
import { openWindows } from "get-windows";

import { appBundle, readWindowOrigin } from "./window-origin";
import type { WindowOrigin } from "./window-origin";
import { keptOrigin, windowRef } from "./window-ref";

/** The picker's previews: small enough to list a dozen windows quickly. */
const CANDIDATE_THUMB = { height: 200, width: 320 };

/** A linked window's picture: enough to recognise it in details. */
const LINK_THUMB = { height: 720, width: 1152 };

const isMac = process.platform === "darwin";

type Listed = Awaited<ReturnType<typeof openWindows>>[number];

/** desktopCapturer names a window "window:<id>:0"; the id is the CGWindowID or the HWND. */
const sourceWindowId = (sourceId: string): number | null => {
  const match = /^window:(?<id>\d+):/u.exec(sourceId);
  const id = Number(match?.groups?.id);

  return Number.isSafeInteger(id) ? id : null;
};

const UINT32 = 2 ** 32;

/** A window number as unsigned: get-windows reports a HWND as signed, the capturer as unsigned. */
const unsigned = (id: number): number => (id < 0 ? id + UINT32 : id);

const sameWindow = (listed: Listed, id: number): boolean =>
  unsigned(listed.id) === unsigned(id);

const NO_ORIGIN: WindowOrigin = { document: null, url: null };

const orNull = (text: string | undefined): string | null =>
  text === undefined || text.trim() === "" ? null : text.trim();

const listedWindows = async (): Promise<readonly Listed[]> => {
  try {
    return await openWindows({
      accessibilityPermission:
        !isMac || systemPreferences.isTrustedAccessibilityClient(false),
      screenRecordingPermission: true,
    });
  } catch {
    return [];
  }
};

interface Candidate {
  readonly sourceId: string;
  readonly listed: Listed | undefined;
  readonly title: string | null;
}

/** A chosen window as linked, with the picker's id for it. */
export interface CapturedLink {
  readonly candidate: string;
  /** The window as linked, without its page or file: those are read after, as `origin`. */
  readonly window: WindowRef;
  /** The page or file the window shows, as kept by the link's rules. Never rejects; slow, so nothing waits on it. */
  readonly origin: Promise<WindowOrigin>;
}

export interface WindowLinker {
  /**
   * The open windows, other than Inset's own, with a small picture of each.
   * The window with the system id `front` comes first, marked as in front.
   */
  readonly list: (front?: number | null) => Promise<readonly WindowCandidate[]>;
  /**
   * Captures the chosen windows as links, in the order chosen, writing their pictures; gone ones are left out.
   * Uses what the last `list` found, so it asks the system for one set of pictures and nothing more; the pages and files the windows show come after, in each link's `origin`.
   */
  readonly capture: (
    ids: readonly string[]
  ) => Promise<readonly CapturedLink[]>;
}

/** The window in front first, keeping the others' order. */
export const frontFirst = <T extends { readonly front?: boolean }>(
  candidates: readonly T[]
): readonly T[] => [
  ...candidates.filter((candidate) => candidate.front === true),
  ...candidates.filter((candidate) => candidate.front !== true),
];

export const createWindowLinker = (deps: {
  /** desktopCapturer ids of Inset's own windows, never offered. */
  readonly ownSourceIds: () => ReadonlySet<string>;
  readonly writeAttachment: (png: Uint8Array) => Promise<string>;
  readonly now: () => Date;
}): WindowLinker => {
  let candidates = new Map<string, Candidate>();

  const sources = async (
    size: typeof CANDIDATE_THUMB
  ): Promise<readonly DesktopCapturerSource[]> => {
    const own = deps.ownSourceIds();

    const all = await desktopCapturer.getSources({
      fetchWindowIcons: false,
      thumbnailSize: size,
      types: ["window"],
    });

    return all.filter(
      (source) => !own.has(source.id) && !source.thumbnail.isEmpty()
    );
  };

  return {
    capture: async (ids) => {
      const chosen = ids.flatMap((id) => {
        const candidate = candidates.get(id);

        return candidate === undefined ? [] : [{ ...candidate, id }];
      });

      if (chosen.length === 0) {
        return [];
      }

      const large = await sources(LINK_THUMB);

      const links = await Promise.all(
        chosen.map(async (candidate): Promise<CapturedLink> => {
          const source = large.find((found) => found.id === candidate.sourceId);
          const window = candidate.listed;

          // The full title: the accessibility lookup matches it exactly.
          const title = orNull(source?.name) ?? candidate.title;

          // Started now, read while the link is already shown.
          const origin: Promise<WindowOrigin> =
            window === undefined
              ? Promise.resolve(NO_ORIGIN)
              : readWindowOrigin({
                  appPath: window.owner.path,
                  knownUrl: "url" in window ? (window.url ?? null) : null,
                  pid: window.owner.processId,
                  title,
                  windowId: unsigned(window.id),
                })
                  .then(keptOrigin)
                  .catch(() => NO_ORIGIN);

          const png = source?.thumbnail.toPNG();
          const size = source?.thumbnail.getSize();

          const linked = windowRef(
            {
              app: orNull(window?.owner.name),
              appPath: appBundle(window?.owner.path),
              document: null,
              thumb:
                png === undefined || size === undefined
                  ? null
                  : {
                      file: await deps.writeAttachment(png),
                      heightPx: Math.max(1, size.height),
                      pixelsPerDip: 1,
                      widthPx: Math.max(1, size.width),
                    },
              title,
              url: null,
            },
            WindowIdSchema.parse(randomUUID()),
            deps.now()
          );

          return { candidate: candidate.id, origin, window: linked };
        })
      );

      return links;
    },
    list: async (front = null) => {
      const [found, listed] = await Promise.all([
        sources(CANDIDATE_THUMB),
        listedWindows(),
      ]);

      candidates = new Map(
        found.map((source) => {
          const windowId = sourceWindowId(source.id);

          return [
            randomUUID(),
            {
              listed:
                windowId === null
                  ? undefined
                  : listed.find((window) => sameWindow(window, windowId)),
              sourceId: source.id,
              title: orNull(source.name),
            },
          ];
        })
      );

      const listedAll = [...candidates.entries()].map(([id, candidate]) => {
        const source = found.find((each) => each.id === candidate.sourceId);
        const app = orNull(candidate.listed?.owner.name);
        const windowId = sourceWindowId(candidate.sourceId);

        const inFront =
          front !== null &&
          windowId !== null &&
          unsigned(windowId) === unsigned(front);

        // Named as the link will be, cleaned once from the title as read; the candidate keeps that title for the lookup on capture.
        const listedOne: WindowCandidate = {
          app: appName(app),
          id,
          thumb: source?.thumbnail.toDataURL() ?? "",
          title:
            candidate.title === null
              ? null
              : windowName({ app, title: candidate.title }),
        };

        return inFront ? { ...listedOne, front: true } : listedOne;
      });

      return frontFirst(listedAll);
    },
  };
};
