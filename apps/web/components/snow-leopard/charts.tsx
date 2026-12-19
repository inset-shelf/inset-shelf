"use client";

import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { z } from "zod";

import type { ChartConfig } from "@/components/ui/chart";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import type { Series } from "@/lib/dashboard";
import { chartRows, colorOf, labelOf, shortDay } from "@/lib/dashboard-view";

const configOf = (series: Series): ChartConfig =>
  Object.fromEntries(
    series.keys.map((key, index) => [
      key,
      { color: colorOf(key, index), label: labelOf(key) },
    ])
  );

// Recharts reads ticks and tooltip titles through these.
const dayTick = (label: string): string => shortDay(label);

const weekTick = (label: string): string => `Week of ${shortDay(label)}`;

/** A tooltip's title arrives as a node; ours are always the row's label. */
const textOf = (value: ReactNode): string => z.string().catch("").parse(value);

const AXIS = {
  axisLine: false,
  minTickGap: 24,
  tickLine: false,
  tickMargin: 8,
} as const;

const Frame = ({
  series,
  children,
  label,
}: {
  series: Series;
  label: string;
  children: React.ReactElement;
}) => (
  <figure aria-label={label}>
    <ChartContainer
      config={configOf(series)}
      className="aspect-auto h-60 w-full"
    >
      {children}
    </ChartContainer>
  </figure>
);

/** Stacked bars, one per day (or week), a segment per key. */
export const StackedBars = ({
  series,
  label,
  week = false,
}: {
  series: Series;
  label: string;
  week?: boolean;
}) => (
  <Frame series={series} label={label}>
    <BarChart data={chartRows(series)}>
      <CartesianGrid vertical={false} />
      <XAxis
        dataKey="label"
        tickFormatter={week ? weekTick : dayTick}
        {...AXIS}
      />
      <YAxis allowDecimals={false} width={32} {...AXIS} />
      <ChartTooltip
        content={
          <ChartTooltipContent
            labelFormatter={(value) =>
              week ? weekTick(textOf(value)) : dayTick(textOf(value))
            }
          />
        }
      />
      <ChartLegend content={<ChartLegendContent />} />
      {series.keys.map((key) => (
        <Bar
          key={key}
          dataKey={key}
          stackId="total"
          fill={`var(--color-${key})`}
          radius={0}
        />
      ))}
    </BarChart>
  </Frame>
);

/** One line per key over the days. */
export const Lines = ({ series, label }: { series: Series; label: string }) => (
  <Frame series={series} label={label}>
    <LineChart data={chartRows(series)}>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="label" tickFormatter={dayTick} {...AXIS} />
      <YAxis allowDecimals={false} width={32} {...AXIS} />
      <ChartTooltip
        content={
          <ChartTooltipContent
            labelFormatter={(value) => dayTick(textOf(value))}
          />
        }
      />
      <ChartLegend content={<ChartLegendContent />} />
      {series.keys.map((key) => (
        <Line
          key={key}
          dataKey={key}
          type="monotone"
          stroke={`var(--color-${key})`}
          strokeWidth={2}
          dot={false}
        />
      ))}
    </LineChart>
  </Frame>
);
