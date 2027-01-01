"use client";

import { PropertyCard } from "@/components/property-card";
import { Notice } from "@/components/matches-view";
import { Button } from "@/components/ui/button";
import { analyzeProperty } from "@/lib/engine/analyze";
import { percent, shortDate } from "@/lib/format";
import type { SavedDeal } from "@/lib/types";

interface SavedViewProps {
  deals: SavedDeal[];
  unsynced: number;
  onRemove: (id: string) => void;
  onSimulate: (deal: SavedDeal) => void;
  onBrowse: () => void;
}

export function SavedView({ deals, unsynced, onRemove, onSimulate, onBrowse }: SavedViewProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Saved deals</h2>
        {unsynced > 0 && (
          <p role="status" className="text-sm text-shortfall">
            {unsynced} {unsynced === 1 ? "change is" : "changes are"} stored on this device and will sync
            when you reconnect.
          </p>
        )}
      </div>
      {deals.length === 0 ? (
        <Notice title="No saved deals" body="Bookmark a property to keep its numbers, online or offline.">
          <Button className="h-11" onClick={onBrowse}>Browse matches</Button>
        </Notice>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {deals.map((deal) => (
            <li key={deal.id} className="[&>*]:h-full">
              <PropertyCard
                property={deal.property} analysis={analyzeProperty(deal.property, deal.scenario)} saved
                onToggleSave={() => onRemove(deal.id)} onSimulate={() => onSimulate(deal)}
                footnote={`Saved ${shortDate(deal.savedAt)} with ${percent(deal.scenario.downPct)} down, ${percent(deal.scenario.annualRate, 2)} and ${deal.scenario.reserveMonths} months of reserves.`}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
