import { Button } from "@inset/ui/components/button";
import type { TutorialAction, WhatsNewView } from "@shared/tutorial";
import { useState } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import { coach } from "./anchors";
import { ReleaseChanges } from "./release-changes";

/** "0.5.0", or "0.4.0–0.5.0" for several releases. */
const versionRange = (view: WhatsNewView): string => {
  const newest = view.releases.at(0)?.version ?? "";
  const oldest = view.releases.at(-1)?.version ?? newest;

  return oldest === newest ? newest : `${oldest}–${newest}`;
};

/**
 * What's new after an update: a quiet badge that opens the changes of every
 * release since the one last seen, as one list, newest first. New features
 * and improvements lead, at most five of them, with the rest a click away in
 * the Changelog; fixes and security changes fold away under them. Show Me
 * spotlights the new controls. The badge goes once the changes were opened
 * and closed, until the next update.
 */
export const WhatsNewBadge = ({
  act,
  onAllReleases,
  view,
}: {
  readonly view: WhatsNewView;
  readonly act: (action: TutorialAction) => void;
  /** All Releases: every release's changes, where the app has a changelog. */
  readonly onAllReleases?: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const range = versionRange(view);

  return (
    <Popover
      onOpenChange={(next) => {
        setOpen(next);

        if (!next) {
          act({ kind: "whatsNewSeen" });
        }
      }}
      open={open}
    >
      <PopoverTrigger asChild>
        <Button
          aria-label={`${view.title} in ${range}`}
          size="xs"
          variant="quiet"
          {...coach("whats-new")}
        >
          <span aria-hidden className="bg-primary size-1.5 rounded-full" />
          {view.title}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={view.title}
        className="max-h-(--radix-popover-content-available-height) overflow-y-auto"
      >
        <h3 className="text-xs font-medium">
          {view.title}
          <span className="text-muted-foreground font-normal tabular-nums">
            {" "}
            · {range}
          </span>
        </h3>
        <ReleaseChanges
          changes={view.releases.flatMap((release) => release.changes)}
          foldMinor
          onMore={onAllReleases}
        />
        {view.tour || onAllReleases !== undefined ? (
          <div className="flex justify-end gap-1.5">
            {onAllReleases === undefined ? null : (
              <Button onClick={onAllReleases} size="xs" variant="quiet">
                All Releases
              </Button>
            )}
            {view.tour ? (
              <Button
                onClick={() => {
                  // The walk counts as seen, so the badge goes with the popover.
                  act({ kind: "whatsNewTour" });
                }}
                size="xs"
                variant="outline"
              >
                Show Me
              </Button>
            ) : null}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
};
