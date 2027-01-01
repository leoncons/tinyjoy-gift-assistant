"use client";

import { AllocationBar } from "@/components/allocation-bar";
import { PercentField, SliderField } from "@/components/slider-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { percent, shortDate, usd } from "@/lib/format";
import type { MaxPriceResult } from "@/lib/engine/reverse";
import type { AppConfig, Scenario } from "@/lib/types";

interface BudgetPanelProps {
  scenario: Scenario;
  result: MaxPriceResult;
  config: AppConfig | null;
  rateIsCustom: boolean;
  stateOptions: { code: string; name: string }[];
  matchCount: number | null;
  onChange: (patch: Partial<Scenario>) => void;
  onUseCurrentRate: () => void;
  onShowMatches: () => void;
}

export function BudgetPanel({
  scenario, result, config, rateIsCustom, stateOptions, matchCount,
  onChange, onUseCurrentRate, onShowMatches,
}: BudgetPanelProps) {
  const rate = config?.rate;
  const rateHint = rate && (
    <>
      {rate.source === "fred" && rate.asOf
        ? `U.S. average ${percent(rate.baseline, 2)} on ${shortDate(rate.asOf)}`
        : `Planning baseline ${percent(rate.baseline, 2)}`}
      {` + ${percent(rate.spread, 2)} foreign-national spread`}
      {rateIsCustom && (
        <Button variant="link" className="h-auto p-0 pl-2 text-xs" onClick={onUseCurrentRate}>
          Use {percent(rate.rate, 2)}
        </Button>
      )}
    </>
  );

  return (
    <div className="space-y-4">
      <Card className="gap-5 p-5">
        <div>
          <h2 className="text-sm text-muted-foreground">Maximum purchase price</h2>
          <p className="text-5xl font-bold tracking-tight" aria-live="polite">
            {usd(result.maxPrice)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            PITIA near {usd(result.pitia)} a month, so rent must reach that to break even.
          </p>
        </div>
        <AllocationBar allocation={result} />
        <Button size="lg" className="h-11 w-full lg:hidden" onClick={onShowMatches}>
          {matchCount === null ? "See matches" : `See ${matchCount} ${matchCount === 1 ? "match" : "matches"}`}
        </Button>
      </Card>

      <Card className="gap-4 p-5">
        <SliderField
          label="Available cash" value={scenario.cash} min={50_000} max={500_000} step={5_000}
          format={usd} onChange={(cash) => onChange({ cash })}
        />
        <label className="block space-y-2 [&>[data-slot=native-select-wrapper]]:w-full">
          <span className="block text-sm text-muted-foreground">Target state</span>
          <NativeSelect
            className="h-11 text-base"
            value={scenario.state}
            onChange={(event) => onChange({ state: event.target.value })}
          >
            {stateOptions.map(({ code, name }) => (
              <NativeSelectOption key={code} value={code}>{name}</NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <SliderField
          label="Minimum DSCR" value={scenario.minDscr} min={0.6} max={1.6} step={0.05}
          format={(value) => value.toFixed(2)}
          onChange={(value) => onChange({ minDscr: Number(value.toFixed(2)) })}
          hint="Rent divided by PITIA. 1.00 breaks even."
        />
      </Card>

      <Card className="gap-4 p-5">
        <h2 className="font-semibold">Loan terms</h2>
        <PercentField
          label="Down payment" value={scenario.downPct} min={15} max={60} step={1}
          onChange={(downPct) => onChange({ downPct })}
        />
        <PercentField
          label="Closing costs" value={scenario.closingPct} min={1} max={8} step={0.5} digits={1}
          onChange={(closingPct) => onChange({ closingPct })}
        />
        <div className="space-y-2">
          <span id="reserves-label" className="block text-sm text-muted-foreground">PITIA reserves</span>
          <ToggleGroup
            type="single" variant="outline" className="w-full" aria-labelledby="reserves-label"
            value={String(scenario.reserveMonths)}
            onValueChange={(value) => value && onChange({ reserveMonths: Number(value) })}
          >
            {[0, 6, 12].map((months) => (
              <ToggleGroupItem
                key={months} value={String(months)}
                className="h-11 flex-1 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              >
                {months === 0 ? "None" : `${months} months`}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <PercentField
          label="30-year fixed rate" value={scenario.annualRate} min={4} max={12} step={0.125} digits={3}
          onChange={(annualRate) => onChange({ annualRate })} hint={rateHint}
        />
        <PercentField
          label="Operating costs, share of rent" value={scenario.opexPct} min={0} max={40} step={1}
          onChange={(opexPct) => onChange({ opexPct })}
          hint="Vacancy, management and repairs. Lowers cash flow, not DSCR."
        />
      </Card>
    </div>
  );
}
