"use client";

import { Button } from "@inset/ui/components/button";
import { cn } from "cn";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { z } from "zod";

import type { Period } from "@/lib/dashboard";
import {
  DEFAULT_PERIOD,
  FeedbackReplySchema,
  PERIODS,
  StatsSchema,
} from "@/lib/dashboard";
import type { Load } from "@/lib/dashboard-view";
import { loadEndpoint } from "@/lib/dashboard-view";

import { Lines, StackedBars } from "./charts";
import { FeedbackTable } from "./feedback-table";

/**
 * Loads `path` again whenever it changes. The two endpoints each have their
 * own call, so a slow GitHub lookup never holds the charts back.
 */
const useEndpoint = <T,>(path: string, schema: z.ZodType<T>): Load<T> => {
  const [state, setState] = useState<{
    readonly path: string;
    readonly load: Load<T>;
  }>({ load: { status: "loading" }, path });

  useEffect(() => {
    const controller = new AbortController();

    const run = async (): Promise<void> => {
      const load = await loadEndpoint(path, schema, controller.signal);

      if (!controller.signal.aborted) {
        setState({ load, path });
      }
    };

    void run();

    return () => {
      controller.abort();
    };
  }, [path, schema]);

  // Until the new path has answered, show the loading state rather than the old numbers.
  return state.path === path ? state.load : { status: "loading" };
};

const Card = ({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) => (
  <section className="bg-card rounded-xl border p-5 shadow-xs">
    <h2 className="text-[15px] font-medium tracking-tight">{title}</h2>
    {note === undefined ? null : (
      <p className="text-muted-foreground mt-0.5 text-[13px]">{note}</p>
    )}
    <div className="mt-4">{children}</div>
  </section>
);

const Message = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground flex h-24 items-center justify-center text-center text-sm">
    {children}
  </p>
);

const Placeholder = ({ className }: { className?: string }) => (
  <div className={cn("bg-muted animate-pulse rounded-md", className)} />
);

const failure = (load: Load<unknown>): ReactNode => {
  if (load.status === "unauthorized") {
    return "Sign in through Cloudflare Access, then reload this page.";
  }

  return load.status === "error" ? load.message : null;
};

const Tile = ({ label, value }: { label: string; value: number | null }) => (
  <div className="bg-card rounded-xl border p-5 shadow-xs">
    <p className="text-muted-foreground text-[13px]">{label}</p>
    {value === null ? (
      <Placeholder className="mt-2 h-8 w-20" />
    ) : (
      <p className="mt-1 text-3xl font-medium tracking-tight tabular-nums">
        {value.toLocaleString()}
      </p>
    )}
  </div>
);

const hasAny = (counts: readonly number[]): boolean =>
  counts.some((count) => count > 0);

const sumRows = (
  rows: readonly { readonly values: Readonly<Record<string, number>> }[]
): readonly number[] =>
  rows.map((row) => Object.values(row.values).reduce((a, b) => a + b, 0));

const ChartCard = ({
  title,
  note,
  load,
  empty,
  children,
}: {
  title: string;
  note?: string;
  load: Load<z.infer<typeof StatsSchema>>;
  empty: (data: z.infer<typeof StatsSchema>) => boolean;
  children: (data: z.infer<typeof StatsSchema>) => ReactNode;
}) => {
  const problem = failure(load);

  let body: ReactNode = <Placeholder className="h-60" />;

  if (problem !== null) {
    body = <Message>{problem}</Message>;
  } else if (load.status === "ok") {
    body = empty(load.data) ? (
      <Message>Nothing in this period yet.</Message>
    ) : (
      children(load.data)
    );
  }

  return (
    <Card title={title} note={note}>
      {body}
    </Card>
  );
};

const FeedbackSection = ({
  load,
  days,
}: {
  load: Load<z.infer<typeof FeedbackReplySchema>>;
  days: Period;
}) => {
  const problem = failure(load);

  let body: ReactNode = (
    <div className="grid gap-2">
      <Placeholder className="h-9" />
      <Placeholder className="h-9" />
      <Placeholder className="h-9" />
    </div>
  );

  if (problem !== null) {
    body = <Message>{problem}</Message>;
  } else if (load.status === "ok") {
    body =
      load.data.rows.length === 0 ? (
        <Message>No feedback in the last {days} days.</Message>
      ) : (
        <>
          {load.data.githubError === null ? null : (
            <p className="mb-3 rounded-lg bg-amber-500/12 px-3 py-2 text-[13px] text-amber-800">
              GitHub could not be reached ({load.data.githubError}), so issue
              states and pull requests are not shown.
            </p>
          )}
          <FeedbackTable reply={load.data} />
        </>
      );
  }

  return (
    <Card
      title="Feedback"
      note="Newest first. Issue states and pull requests are read live from GitHub."
    >
      {body}
    </Card>
  );
};

export const Dashboard = () => {
  const [days, setDays] = useState<Period>(DEFAULT_PERIOD);

  const stats = useEndpoint(
    `/api/snow-leopard/stats?days=${days}`,
    StatsSchema
  );

  const feedback = useEndpoint(
    `/api/snow-leopard/feedback?days=${days}`,
    FeedbackReplySchema
  );

  const totals = stats.status === "ok" ? stats.data.totals : null;

  return (
    <main className="mx-auto grid max-w-[1200px] gap-5 px-5 py-8 md:px-10 md:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Downloads, updates and feedback for Inset Shelf. Days are UTC.
          </p>
        </div>
        <fieldset className="m-0 flex gap-1.5 border-0 p-0">
          <legend className="sr-only">Period</legend>
          {PERIODS.map((period) => (
            <Button
              key={period}
              type="button"
              size="sm"
              variant={period === days ? "default" : "outline"}
              aria-pressed={period === days}
              onClick={() => {
                setDays(period);
              }}
            >
              {period} days
            </Button>
          ))}
        </fieldset>
      </header>

      <div className="grid gap-5 sm:grid-cols-3">
        <Tile label="Downloads" value={totals?.downloads ?? null} />
        <Tile label="Updates" value={totals?.updates ?? null} />
        <Tile label="Feedback" value={totals?.feedback ?? null} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard
          title="Downloads per day"
          note="Clicks on the download buttons, by operating system."
          load={stats}
          empty={(data) => !hasAny(sumRows(data.downloads.rows))}
        >
          {(data) => (
            <StackedBars
              series={data.downloads}
              label="Downloads per day by operating system"
            />
          )}
        </ChartCard>
        <ChartCard
          title="Updates per day"
          note="Finished update downloads, by channel."
          load={stats}
          empty={(data) => !hasAny(sumRows(data.updates.rows))}
        >
          {(data) => (
            <Lines series={data.updates} label="Updates per day by channel" />
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="Feedback per week"
        note="Sends with a face, by face. A Send counts once."
        load={stats}
        empty={(data) => !hasAny(sumRows(data.feedback.rows))}
      >
        {(data) => (
          <StackedBars
            series={data.feedback}
            week
            label="Feedback per week by face"
          />
        )}
      </ChartCard>

      <FeedbackSection load={feedback} days={days} />
    </main>
  );
};
