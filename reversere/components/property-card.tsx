"use client";

import { cn } from "cn";
import { Bookmark, ChartColumnStacked, MapPin, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { DscrBadge } from "@/components/dscr-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Analysis } from "@/lib/engine/analyze";
import { signedUsd, usd } from "@/lib/format";
import type { Property, RentSource, TaxSource } from "@/lib/types";

const RENT_NOTE: Record<RentSource, string> = {
  avm: "RentCast rent estimate",
  comps: "Rent from nearby listings",
  ratio: "Rough rent: state average only",
  sample: "Sample rent",
};
const TAX_NOTE: Record<TaxSource, string> = {
  record: "tax from county record",
  estimate: "tax estimated",
  sample: "sample tax",
};

interface PropertyCardProps {
  property: Property;
  analysis: Analysis;
  saved: boolean;
  onToggleSave: () => void;
  onSimulate: () => void;
  /** Present for live listings that still use estimated figures. */
  onVerify?: () => Promise<unknown>;
  footnote?: string;
}

export function PropertyCard({
  property, analysis, saved, onToggleSave, onSimulate, onVerify, footnote,
}: PropertyCardProps) {
  const [verification, setVerification] = useState<"idle" | "loading" | string>("idle");
  const facts = [
    property.beds !== null && `${property.beds} bd`,
    property.baths !== null && `${property.baths} ba`,
    property.sqft !== null && `${property.sqft.toLocaleString("en-US")} sq ft`,
    property.type,
  ].filter(Boolean);
  const pills = [
    ["P&I", analysis.principalAndInterest],
    ["Tax", analysis.tax],
    ["Insurance", analysis.insurance],
    ["HOA", analysis.hoa],
  ] as const;
  const location = `${property.city}, ${property.state} ${property.zip}`;
  const isReal = property.rentSource !== "sample";

  async function verify() {
    setVerification("loading");
    try {
      await onVerify?.();
      setVerification("idle");
    } catch (error) {
      setVerification(error instanceof Error ? error.message : "Verification failed.");
    }
  }

  return (
    <Card className="gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-2xl font-bold tracking-tight">{usd(property.price)}</p>
          <h3 className="mt-0.5 font-medium">{property.address}</h3>
          <p className="text-sm text-muted-foreground">{location}</p>
          <p className="text-sm text-muted-foreground">{facts.join(", ")}</p>
        </div>
        <DscrBadge dscr={analysis.dscr} />
      </div>

      <dl className="grid grid-cols-3 gap-3 border-y py-3">
        <Figure label="Gross rent" value={usd(property.monthlyRent)} />
        <Figure
          label="Net cash flow" value={signedUsd(analysis.netCashFlow)}
          className={analysis.netCashFlow >= 0 ? "text-gain" : "text-shortfall"}
        />
        <Figure label="Cash at close" value={usd(analysis.cashNeeded)} />
      </dl>

      <div>
        <p className="mb-2 text-sm">
          <span className="text-muted-foreground">PITIA </span>
          <span className="font-semibold tabular-nums">{usd(analysis.pitia)}</span>
          <span className="text-muted-foreground"> a month</span>
        </p>
        <ul className="flex flex-wrap gap-1.5">
          {pills.map(([label, amount]) => (
            <li key={label} className="rounded-full bg-muted px-2.5 py-1 text-xs tabular-nums">
              <span className="text-muted-foreground">{label} </span>{usd(amount)}
            </li>
          ))}
        </ul>
      </div>

      <p className="text-xs text-muted-foreground">
        {footnote ?? `${RENT_NOTE[property.rentSource]}, ${TAX_NOTE[property.taxSource]}.`}
      </p>

      <div className="mt-auto flex flex-wrap gap-2">
        <Button className="h-11 flex-1" variant="secondary" onClick={onSimulate}>
          <ChartColumnStacked aria-hidden="true" /> Simulate hold
        </Button>
        {isReal && (
          <Button asChild variant="outline" size="icon" className="size-11">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${property.address}, ${location}`)}`}
              target="_blank" rel="noreferrer" aria-label={`Open ${property.address} in Google Maps`}
            >
              <MapPin aria-hidden="true" />
            </a>
          </Button>
        )}
        <Button
          variant="outline" size="icon" className="size-11" aria-pressed={saved}
          aria-label={saved ? `Remove ${property.address} from saved deals` : `Save ${property.address}`}
          onClick={onToggleSave}
        >
          <Bookmark aria-hidden="true" className={cn(saved && "fill-primary text-primary")} />
        </Button>
        {onVerify && (
          <Button
            variant="outline" className="h-11 w-full" disabled={verification === "loading"} onClick={verify}
          >
            <ShieldCheck aria-hidden="true" />
            {verification === "loading" ? "Checking" : "Check rent and tax (2 API credits)"}
          </Button>
        )}
      </div>
      {verification !== "idle" && verification !== "loading" && (
        <p role="alert" className="text-sm text-shortfall">{verification}</p>
      )}
    </Card>
  );
}

function Figure({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("font-semibold tabular-nums", className)}>{value}</dd>
    </div>
  );
}
