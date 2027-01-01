"use client";

import { useState } from "react";
import { PropertyCard } from "@/components/property-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { SORTS, type MatchResult, type SortKey } from "@/lib/engine/analyze";
import type { Property, Scenario } from "@/lib/types";

const PAGE = 24;

interface MatchesViewProps {
  result: MatchResult | null;
  scenario: Scenario;
  sort: SortKey;
  live: boolean;
  error: string | null;
  savedIds: Set<string>;
  onSort: (sort: SortKey) => void;
  onRetry: () => void;
  onToggleSave: (property: Property) => void;
  onSimulate: (property: Property) => void;
  onVerify: (property: Property) => Promise<unknown>;
  onLowerDscr: () => void;
}

export function MatchesView({
  result, scenario, sort, live, error, savedIds,
  onSort, onRetry, onToggleSave, onSimulate, onVerify, onLowerDscr,
}: MatchesViewProps) {
  const [limit, setLimit] = useState(PAGE);

  if (error) {
    return (
      <Notice title="Listings did not load" body={error}>
        <Button className="h-11" onClick={onRetry}>Try again</Button>
      </Notice>
    );
  }
  if (!result) {
    return (
      <div className="grid gap-4 xl:grid-cols-2" role="status" aria-label="Loading listings">
        {[0, 1, 2, 3].map((n) => <Card key={n} className="h-80 animate-pulse" />)}
      </div>
    );
  }

  const { matches, belowDscr } = result;
  const floor = scenario.minDscr.toFixed(2);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold" aria-live="polite">
          {matches.length} {matches.length === 1 ? "property" : "properties"} at DSCR {floor} or better
        </h2>
        {matches.length > 1 && (
          <NativeSelect
            className="h-11 text-base md:text-sm" aria-label="Sort properties" value={sort}
            onChange={(event) => onSort(event.target.value as SortKey)}
          >
            {Object.entries(SORTS).map(([key, label]) => (
              <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </div>

      {matches.length === 0 ? (
        <Notice
          title="Nothing fits yet"
          body={
            belowDscr > 0
              ? `${belowDscr} affordable ${belowDscr === 1 ? "property falls" : "properties fall"} below DSCR ${floor}.`
              : "Every listing here needs more cash. Raise your cash, lower the down payment or pick another state."
          }
        >
          {belowDscr > 0 && (
            <Button className="h-11" onClick={onLowerDscr}>Show shortfall properties</Button>
          )}
        </Notice>
      ) : (
        <>
          <ul className="grid gap-4 xl:grid-cols-2">
            {matches.slice(0, limit).map(({ property, analysis }) => (
              <li key={property.id} className="[&>*]:h-full">
                <PropertyCard
                  property={property} analysis={analysis} saved={savedIds.has(property.id)}
                  onToggleSave={() => onToggleSave(property)}
                  onSimulate={() => onSimulate(property)}
                  onVerify={live && property.rentSource !== "avm" ? () => onVerify(property) : undefined}
                />
              </li>
            ))}
          </ul>
          {matches.length > limit && (
            <Button variant="outline" className="h-11 w-full" onClick={() => setLimit(limit + PAGE)}>
              Show more
            </Button>
          )}
          {belowDscr > 0 && (
            <p className="text-sm text-muted-foreground">
              {belowDscr} more {belowDscr === 1 ? "fits" : "fit"} the budget but fall below DSCR {floor}.
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function Notice({
  title, body, children,
}: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <Card className="items-start gap-3 p-6">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="max-w-prose text-muted-foreground">{body}</p>
      {children}
    </Card>
  );
}
