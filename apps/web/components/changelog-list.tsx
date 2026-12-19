"use client";

import {
  Shield01Icon,
  SparklesIcon,
  TradeUpIcon,
  Wrench01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@inset/ui/lib/utils";
import { useState } from "react";

import type {
  GroupedRelease,
  Platform,
  PlatformChangelogs,
  ReleaseChangeGroup,
  ReleaseChangeKind,
  ShownReleaseChange,
} from "@/lib/changelog";
import { useBrowserValue } from "@/lib/use-browser-value";

import { AppleGlyph, WindowsGlyph } from "./glyphs";

const ICONS: Record<ReleaseChangeKind, typeof SparklesIcon> = {
  feature: SparklesIcon,
  fix: Wrench01Icon,
  improvement: TradeUpIcon,
  security: Shield01Icon,
};

const detectPlatform = (): Platform =>
  /win/iu.test(navigator.userAgent) ? "windows" : "mac";

const RequestedByUsers = ({
  change,
}: {
  readonly change: ShownReleaseChange;
}) =>
  change.ask?.by === "others" ? (
    <span className="bg-tile text-muted-foreground ml-1.5 inline-block rounded-sm px-1.5 py-px text-xs font-normal whitespace-nowrap">
      Requested by users
    </span>
  ) : null;

const ChangeGroup = ({ group }: { readonly group: ReleaseChangeGroup }) => (
  <section aria-label={group.label} className="space-y-2.5">
    <h3
      className={cn(
        "flex items-center gap-1.5 text-[13px] font-medium tracking-[-0.005em]",
        group.minor ? "text-muted-foreground" : "text-foreground/80"
      )}
    >
      <HugeiconsIcon
        icon={ICONS[group.kind]}
        aria-hidden="true"
        className="size-3.5 shrink-0"
      />
      {group.label}
    </h3>
    <ul className="space-y-3">
      {group.changes.map((change) => (
        <li
          key={change.title}
          className={cn(
            "text-[15px] leading-relaxed",
            group.minor ? "text-muted-foreground" : "text-neutral-700"
          )}
        >
          <span
            className={cn(
              "font-medium",
              group.minor ? "text-foreground/80" : "text-foreground"
            )}
          >
            {change.title}
          </span>
          <RequestedByUsers change={change} />
          <span> {change.text}</span>
        </li>
      ))}
    </ul>
  </section>
);

const ReleaseEntry = ({
  latest,
  release,
}: {
  readonly latest: boolean;
  readonly release: GroupedRelease;
}) => {
  const anchor = `v${release.version}`;

  return (
    <li
      id={anchor}
      className="border-border scroll-mt-24 border-t py-10 first:border-t-0 first:pt-2 md:grid md:grid-cols-[150px_1fr] md:gap-10 md:py-12"
    >
      <div className="mb-5 flex items-baseline gap-2.5 md:sticky md:top-24 md:mb-0 md:flex-col md:gap-1.5 md:self-start">
        <h2 className="text-[19px] leading-snug font-medium tracking-[-0.02em] tabular-nums">
          <a
            href={`#${anchor}`}
            className="hover:text-brand rounded-sm transition-colors"
          >
            Version {release.version}
          </a>
        </h2>
        {latest ? (
          <span className="bg-sky-light text-brand inline-flex w-fit items-center rounded-md px-2 py-0.5 text-xs font-medium">
            Latest
          </span>
        ) : null}
      </div>
      <div className="space-y-7">
        {release.groups.map((group) => (
          <ChangeGroup group={group} key={group.kind} />
        ))}
      </div>
    </li>
  );
};

const PLATFORM_OPTIONS: readonly {
  readonly id: Platform;
  readonly label: string;
}[] = [
  { id: "mac", label: "macOS" },
  { id: "windows", label: "Windows" },
];

export const ChangelogList = ({
  changelogs,
}: {
  readonly changelogs: PlatformChangelogs;
}) => {
  const detected = useBrowserValue(detectPlatform, "mac");
  const [selected, setSelected] = useState<Platform | null>(null);
  const platform = selected ?? detected;
  const releases = changelogs[platform];

  return (
    <div>
      <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
        <fieldset className="bg-tile inline-flex rounded-[10px] border-0 p-1">
          <legend className="sr-only">Platform wording</legend>
          {PLATFORM_OPTIONS.map(({ id, label }) => {
            const active = platform === id;

            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelected(id);
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-[13px] font-medium transition-colors",
                  active
                    ? "text-foreground bg-white shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {id === "mac" ? (
                  <AppleGlyph className="-mt-0.5 size-3.5" />
                ) : (
                  <WindowsGlyph className="size-3" />
                )}
                {label}
              </button>
            );
          })}
        </fieldset>
        <p className="text-muted-foreground text-[13px]">
          Shortcuts and menus shown for{" "}
          {platform === "mac" ? "macOS" : "Windows"}.
        </p>
      </div>

      <ol className="mt-10">
        {releases.map((release, index) => (
          <ReleaseEntry
            key={release.version}
            latest={index === 0}
            release={release}
          />
        ))}
      </ol>
    </div>
  );
};
