import { ArrowDown01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type { TutorialAction, WhatsNewView } from "@shared/tutorial";

import { coach } from "./anchors";

/**
 * What's new at the top of the list, once after an update: each release
 * since the one last seen, newest first, with what changed. Show Me
 * spotlights the new controls. Closing it keeps it closed until the next
 * update; Help › What's New brings it back.
 */
export const WhatsNew = ({
  act,
  view,
}: {
  readonly view: WhatsNewView;
  readonly act: (action: TutorialAction) => void;
}) => {
  const open = !view.collapsed;
  const [newest] = view.releases;
  const several = view.releases.length > 1;

  return (
    <section
      aria-label={view.title}
      className="bg-background/60 border-foreground/10 mr-2 mb-2 rounded-lg border"
      {...coach("whats-new")}
    >
      <header className="flex h-9 items-center gap-1 pr-1 pl-1">
        <button
          aria-expanded={open}
          className="hover:bg-foreground/5 focus-visible:ring-ring/50 flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 text-left text-xs outline-none focus-visible:ring-2"
          onClick={() => {
            act({ collapsed: open, kind: "collapseWhatsNew" });
          }}
          type="button"
        >
          <HugeiconsIcon
            className={cn(
              "text-muted-foreground size-3.5 shrink-0 motion-safe:transition-transform",
              !open && "-rotate-90"
            )}
            icon={ArrowDown01Icon}
          />
          <span className="font-medium">{view.title}</span>
          {newest === undefined || several ? null : (
            <span className="text-muted-foreground tabular-nums">
              · {newest.version}
            </span>
          )}
        </button>
        <Button
          aria-label={`Close ${view.title}`}
          onClick={() => {
            act({ kind: "dismissWhatsNew" });
          }}
          size="icon-xs"
          variant="quiet"
        >
          <HugeiconsIcon icon={Cancel01Icon} />
        </Button>
      </header>
      {open ? (
        <div className="flex flex-col gap-2 px-3 pb-3">
          {view.releases.map((release) => (
            <section
              aria-label={`Version ${release.version}`}
              key={release.version}
            >
              {several ? (
                <h3 className="text-muted-foreground mb-1 text-xs font-medium tabular-nums">
                  Version {release.version}
                </h3>
              ) : null}
              <ul className="flex flex-col gap-1.5">
                {release.changes.map((change) => (
                  <li className="text-xs leading-snug" key={change.title}>
                    <span className="font-medium">{change.title}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      {change.text}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {view.tour ? (
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  act({ kind: "whatsNewTour" });
                }}
                size="xs"
                variant="outline"
              >
                Show Me
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};
