"use client";

import { cn } from "cn";
import { Bookmark } from "lucide-react";
import { useMemo } from "react";
import { DscrBadge } from "@/components/dscr-badge";
import { CashFlowChart, EquityChart } from "@/components/hold-charts";
import { Notice } from "@/components/matches-view";
import { PercentField, SliderField } from "@/components/slider-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  NativeSelect, NativeSelectOptGroup, NativeSelectOption,
} from "@/components/ui/native-select";
import { FIRPTA_WITHHOLDING_PCT } from "@/lib/defaults";
import { analyzeProperty } from "@/lib/engine/analyze";
import { simulateHold } from "@/lib/engine/simulate";
import { percent, signedUsd, usd } from "@/lib/format";
import type { HoldPlan, Property, Scenario } from "@/lib/types";

export interface PropertyGroup {
  label: string;
  /** "deal" options use the scenario stored with the deal. */
  kind: "listing" | "deal";
  properties: Property[];
}

interface SimulatorViewProps {
  groups: PropertyGroup[];
  selected: { kind: "listing" | "deal"; property: Property; scenario: Scenario } | null;
  plan: HoldPlan;
  isSaved: boolean;
  onSelect: (kind: "listing" | "deal", id: string) => void;
  onPlanChange: (patch: Partial<HoldPlan>) => void;
  onSave: () => void;
}

export function SimulatorView({
  groups, selected, plan, isSaved, onSelect, onPlanChange, onSave,
}: SimulatorViewProps) {
  const rows = useMemo(
    () => (selected ? simulateHold(selected.property, selected.scenario, plan) : []),
    [selected, plan],
  );
  if (!selected) {
    return <Notice title="No property to simulate" body="Listings appear here once they load." />;
  }

  const { property, scenario } = selected;
  const analysis = analyzeProperty(property, scenario);
  const exit = rows[rows.length - 1];
  const years = `${plan.years} ${plan.years === 1 ? "year" : "years"}`;

  return (
    <div className="space-y-4">
      <Card className="gap-4 p-5">
        <label className="block space-y-2 [&>[data-slot=native-select-wrapper]]:w-full">
          <span className="block text-sm text-muted-foreground">Property</span>
          <NativeSelect
            className="h-11 text-base" value={`${selected.kind}:${property.id}`}
            onChange={(event) => {
              const [kind, ...id] = event.target.value.split(":");
              onSelect(kind as "listing" | "deal", id.join(":"));
            }}
          >
            {groups.filter((g) => g.properties.length > 0).map((group) => (
              <NativeSelectOptGroup key={group.label} label={group.label}>
                {group.properties.map((p) => (
                  <NativeSelectOption key={p.id} value={`${group.kind}:${p.id}`}>
                    {p.address}, {p.city} {p.state} ({usd(p.price)})
                  </NativeSelectOption>
                ))}
              </NativeSelectOptGroup>
            ))}
          </NativeSelect>
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {percent(scenario.downPct)} down at {percent(scenario.annualRate, 2)}, rent{" "}
            {usd(property.monthlyRent)}, PITIA {usd(analysis.pitia)}
            {selected.kind === "deal" && " (saved terms)"}
          </p>
          <DscrBadge dscr={analysis.dscr} />
        </div>
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          <SliderField
            label="Hold horizon" value={plan.years} min={1} max={15} step={1}
            format={(n) => `${n} ${n === 1 ? "year" : "years"}`}
            onChange={(next) => onPlanChange({ years: next })}
          />
          <PercentField
            label="Home appreciation" value={plan.appreciation} min={-3} max={10} step={0.5} digits={1}
            onChange={(appreciation) => onPlanChange({ appreciation })}
          />
          <PercentField
            label="Rent growth" value={plan.rentGrowth} min={0} max={10} step={0.5} digits={1}
            onChange={(rentGrowth) => onPlanChange({ rentGrowth })}
          />
          <PercentField
            label="Tax, insurance and HOA growth" value={plan.costGrowth} min={0} max={10} step={0.5} digits={1}
            onChange={(costGrowth) => onPlanChange({ costGrowth })}
          />
        </div>
        <Button variant="secondary" className="h-11" onClick={onSave}>
          <Bookmark aria-hidden="true" className={cn(isSaved && "fill-primary text-primary")} />
          {isSaved ? "Update saved deal" : "Save this scenario"}
        </Button>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Outcome
          title={`Move in after ${years}`} value={usd(exit.moveInEquity)}
          lines={[
            ["Home value", usd(exit.homeValue)],
            ["Loan balance", usd(-exit.loanBalance)],
            ["Cash flow collected", signedUsd(exit.cumulativeCashFlow)],
          ]}
        />
        <Outcome
          title={`Sell after ${years}`} value={usd(exit.netProceeds)}
          lines={[
            ["Move-in equity", usd(exit.moveInEquity)],
            ["Selling costs (6%)", usd(-exit.sellingCosts)],
            ["Total profit, cash flow included", signedUsd(exit.profitIfSold)],
          ]}
        />
      </div>

      <Card className="p-5"><EquityChart rows={rows} /></Card>
      <Card className="p-5"><CashFlowChart rows={rows} /></Card>

      <p className="text-sm text-muted-foreground">
        Foreign sellers usually face FIRPTA withholding of {percent(FIRPTA_WITHHOLDING_PCT)} of the sale
        price, about {usd(exit.homeValue * FIRPTA_WITHHOLDING_PCT)} here, credited against the U.S. tax
        owed. Figures exclude income tax and capital gains tax.
      </p>
    </div>
  );
}

function Outcome({
  title, value, lines,
}: { title: string; value: string; lines: [string, string][] }) {
  return (
    <Card className="gap-3 p-5">
      <div>
        <h3 className="text-sm text-muted-foreground">{title}</h3>
        <p className="text-3xl font-bold tracking-tight">{value}</p>
      </div>
      <dl className="space-y-1.5 border-t pt-3 text-sm">
        {lines.map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium tabular-nums">{amount}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
