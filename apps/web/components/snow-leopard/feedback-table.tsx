import { cn } from "cn";

import type { FeedbackReply } from "@/lib/dashboard";
import type { Badge, Tone } from "@/lib/dashboard-view";
import {
  issueBadge,
  issueUrl,
  issueView,
  pullBadge,
  stamp,
} from "@/lib/dashboard-view";
import { FACE_LABELS } from "@/lib/feedback";

const TONES: Readonly<Record<Tone, string>> = {
  gray: "bg-muted text-muted-foreground",
  green: "bg-emerald-500/12 text-emerald-700",
  red: "bg-rose-500/12 text-rose-700",
  violet: "bg-violet-500/12 text-violet-700",
};

const Pill = ({ badge }: { badge: Badge }) => (
  <span
    className={cn(
      "inline-block rounded-full px-1.5 py-px text-[11px] leading-4 font-medium",
      TONES[badge.tone]
    )}
  >
    {badge.text}
  </span>
);

const Link = ({ href, children }: { href: string; children: string }) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    className="text-brand underline decoration-current/30 underline-offset-[3px] hover:decoration-current"
  >
    {children}
  </a>
);

const DASH = <span className="text-muted-foreground">–</span>;

const Issue = ({ view }: { view: ReturnType<typeof issueView> }) => {
  if (view.kind === "none") {
    return DASH;
  }

  if (view.kind === "found") {
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        <Link href={view.issue.url}>{`#${view.number}`}</Link>
        <Pill badge={issueBadge(view.issue)} />
      </span>
    );
  }

  return <Link href={issueUrl(view.number)}>{`#${view.number}`}</Link>;
};

const PULL_NOTES = {
  missing: "issue not found",
  unavailable: "couldn’t load",
} as const;

const Pulls = ({ view }: { view: ReturnType<typeof issueView> }) => {
  if (view.kind === "none") {
    return DASH;
  }

  if (view.kind !== "found") {
    return (
      <span className="text-muted-foreground">{PULL_NOTES[view.kind]}</span>
    );
  }

  return view.issue.pulls.length === 0 ? (
    <span className="text-muted-foreground">no PR yet</span>
  ) : (
    <ul className="grid gap-1">
      {view.issue.pulls.map((pull) => (
        <li key={pull.number} className="flex items-center gap-1.5">
          <Link href={pull.url}>{`#${pull.number}`}</Link>
          <Pill badge={pullBadge(pull)} />
        </li>
      ))}
    </ul>
  );
};

const HEAD = [
  "Date",
  "Face",
  "Note",
  "Version / OS",
  "Triage",
  "Theme",
  "Issue",
  "Pull requests",
] as const;

export const FeedbackTable = ({ reply }: { reply: FeedbackReply }) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-[920px] border-collapse text-left text-[13px]">
      <thead>
        <tr className="text-muted-foreground border-b text-xs">
          {HEAD.map((name) => (
            <th key={name} className="px-3 py-2 font-medium whitespace-nowrap">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {reply.rows.map((row) => {
          const view = issueView(row, reply.issues);

          return (
            <tr key={row.id} className="border-b align-top last:border-b-0">
              <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                {stamp(row.created_at)}
              </td>
              <td className="px-3 py-2.5 whitespace-nowrap">
                {row.face === null ? (
                  <span className="text-muted-foreground">–</span>
                ) : (
                  <span title={FACE_LABELS[row.face].label}>
                    {FACE_LABELS[row.face].emoji}
                  </span>
                )}
              </td>
              <td className="max-w-[360px] px-3 py-2.5 break-words whitespace-pre-line">
                {row.notes === "" ? (
                  <span className="text-muted-foreground">No text</span>
                ) : (
                  <span className="line-clamp-4">{row.notes}</span>
                )}
              </td>
              <td className="text-muted-foreground px-3 py-2.5 whitespace-nowrap">
                {[row.app_version, row.os, row.channel]
                  .filter((part) => part !== null)
                  .join(" · ") || "–"}
              </td>
              <td className="px-3 py-2.5 whitespace-nowrap">
                {row.triage_status}
              </td>
              <td className="px-3 py-2.5">{row.theme ?? "–"}</td>
              <td className="px-3 py-2.5 whitespace-nowrap">
                <Issue view={view} />
              </td>
              <td className="px-3 py-2.5">
                <Pulls view={view} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
