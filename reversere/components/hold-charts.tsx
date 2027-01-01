"use client";

import { useState } from "react";
import {
  Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps,
} from "recharts";
import { Button } from "@/components/ui/button";
import type { HoldYear } from "@/lib/engine/simulate";
import { signedUsd, usd, usdCompact } from "@/lib/format";

interface Series {
  key: keyof HoldYear;
  label: string;
  color: string;
}

const STACK: Series[] = [
  { key: "downPayment", label: "Down payment", color: "var(--series-down)" },
  { key: "principalPaid", label: "Principal paydown", color: "var(--series-principal)" },
  { key: "appreciation", label: "Appreciation", color: "var(--series-appreciation)" },
  { key: "cumulativeCashFlow", label: "Cumulative cash flow", color: "var(--series-cash)" },
];
const LINES: Series[] = [
  { key: "moveInEquity", label: "Move-in equity", color: "var(--foreground)" },
  { key: "netProceeds", label: "Net proceeds if sold", color: "var(--series-proceeds)" },
];
const ANNUAL: Series[] = [
  { key: "annualCashFlow", label: "Cash flow that year", color: "var(--series-cash)" },
];

const axis = {
  tick: { fill: "var(--muted-foreground)", fontSize: 12 },
  tickLine: false,
  axisLine: false,
} as const;
const margin = { top: 8, right: 4, bottom: 0, left: 0 };

function tooltipFor(series: Series[]) {
  return function ChartTooltip({ active, payload, label }: TooltipContentProps) {
    const row = payload?.[0]?.payload as HoldYear | undefined;
    if (!active || !row) return null;
    return (
      <div className="rounded-lg border bg-background p-3 text-sm shadow-lg">
        <p className="mb-1.5 font-semibold">Year {label}</p>
        {series.map((s) => (
          <p key={s.key} className="flex items-center gap-2">
            <span className="size-2.5 rounded-xs" style={{ background: s.color }} />
            <span className="text-muted-foreground">{s.label}</span>
            <span className="ml-auto pl-4 font-medium tabular-nums">{usd(row[s.key])}</span>
          </p>
        ))}
      </div>
    );
  };
}
const EquityTooltip = tooltipFor([...STACK, ...LINES]);
const CashTooltip = tooltipFor(ANNUAL);

export function EquityChart({ rows }: { rows: HoldYear[] }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <figure>
      <figcaption className="mb-3">
        <h3 className="font-semibold">Equity at the end of each year</h3>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {STACK.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs" style={{ background: s.color }} />{s.label}
            </li>
          ))}
          {LINES.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="h-0.5 w-4" style={{ background: s.color }} />{s.label}
            </li>
          ))}
        </ul>
      </figcaption>
      <div className="h-72 sm:h-80">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={margin} stackOffset="sign" accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="year" {...axis} />
            <YAxis width={52} tickFormatter={usdCompact} {...axis} />
            <Tooltip content={EquityTooltip} cursor={{ fill: "var(--muted)", opacity: 0.5 }} />
            <ReferenceLine y={0} stroke="var(--input)" />
            {STACK.map((s) => (
              <Bar
                key={s.key} dataKey={s.key} name={s.label} stackId="equity" fill={s.color}
                stroke="var(--card)" strokeWidth={2} maxBarSize={24} isAnimationActive={false}
              />
            ))}
            {LINES.map((s) => (
              <Line
                key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2}
                isAnimationActive={false}
                dot={{ r: 4, fill: s.color, stroke: "var(--card)", strokeWidth: 2 }}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <Button
        variant="link" className="h-11 px-0" aria-expanded={showTable}
        onClick={() => setShowTable(!showTable)}
      >
        {showTable ? "Hide table" : "Show numbers as a table"}
      </Button>
      {showTable && (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Yearly figures">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-3 text-left font-medium">Year</th>
                {[...STACK, ...LINES].map((s) => (
                  <th key={s.key} scope="col" className="px-3 py-2 font-medium">{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.year} className="border-t">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">{row.year}</th>
                  {[...STACK, ...LINES].map((s) => (
                    <td key={s.key} className="px-3 py-2">{usd(row[s.key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  );
}

export function CashFlowChart({ rows }: { rows: HoldYear[] }) {
  const last = rows[rows.length - 1];
  return (
    <figure>
      <figcaption className="mb-3">
        <h3 className="font-semibold">Cash flow per year</h3>
        <p className="text-sm text-muted-foreground">
          {signedUsd(rows[0].annualCashFlow)} in year 1, {signedUsd(last.annualCashFlow)} in year {last.year}
        </p>
      </figcaption>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={margin} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="year" {...axis} />
            <YAxis width={52} tickFormatter={usdCompact} {...axis} />
            <Tooltip content={CashTooltip} cursor={{ fill: "var(--muted)", opacity: 0.5 }} />
            <ReferenceLine y={0} stroke="var(--input)" />
            <Bar
              dataKey="annualCashFlow" name="Cash flow that year" fill="var(--series-cash)"
              radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
