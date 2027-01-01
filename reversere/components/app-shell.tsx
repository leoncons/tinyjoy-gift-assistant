"use client";

import { cn } from "cn";
import { Bookmark, Building2, ChartColumnStacked, SlidersHorizontal } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { BudgetPanel } from "@/components/budget-panel";
import { MatchesView } from "@/components/matches-view";
import { InstallPrompt, ServiceWorker } from "@/components/pwa";
import { SavedView } from "@/components/saved-view";
import { SimulatorView, type PropertyGroup } from "@/components/simulator-view";
import { removeDeal, saveDeal, startDealSync, useDeals } from "@/lib/client/deals";
import { holdPlanStore, scenarioStore } from "@/lib/client/settings";
import { useAppConfig, useListings } from "@/lib/client/use-market-data";
import { priceBand } from "@/lib/defaults";
import { matchProperties, type SortKey } from "@/lib/engine/analyze";
import { solveMaxPrice } from "@/lib/engine/reverse";
import { shortDate } from "@/lib/format";
import { stateProfile, STATES } from "@/lib/states";
import type { Property, Scenario } from "@/lib/types";

const VIEWS = [
  { id: "budget", label: "Budget", icon: SlidersHorizontal },
  { id: "matches", label: "Matches", icon: Building2 },
  { id: "simulator", label: "Simulator", icon: ChartColumnStacked },
  { id: "saved", label: "Saved", icon: Bookmark },
] as const;
type View = (typeof VIEWS)[number]["id"];

/** First state shown when live data is on, because RentCast searches one state at a time. */
const DEFAULT_LIVE_STATE = "OH";

/** The open view lives in the URL hash, so the back button works. */
function useView(): [View, (view: View) => void] {
  const hash = useSyncExternalStore(
    (notify) => {
      window.addEventListener("hashchange", notify);
      return () => window.removeEventListener("hashchange", notify);
    },
    () => window.location.hash.slice(1),
    () => "",
  );
  const view = VIEWS.find((v) => v.id === hash)?.id ?? "budget";
  return [
    view,
    (next) => {
      window.location.hash = next;
      window.scrollTo({ top: 0 });
    },
  ];
}

export function AppShell() {
  const [view, setView] = useView();
  const { scenario: stored, rateIsCustom } = scenarioStore.use();
  const plan = holdPlanStore.use();
  const { deals, unsynced } = useDeals();
  const { config, failed: configFailed } = useAppConfig();
  const [sort, setSort] = useState<SortKey>("dscr");
  const [selection, setSelection] = useState<{ kind: "listing" | "deal"; id: string } | null>(null);

  useEffect(() => startDealSync(), []);

  const live = config?.live ?? false;
  const scenario = useMemo<Scenario>(
    () => ({
      ...stored,
      annualRate: rateIsCustom || !config ? stored.annualRate : config.rate.rate,
      state: live && stored.state === "ALL" ? DEFAULT_LIVE_STATE : stored.state,
    }),
    [stored, rateIsCustom, config, live],
  );

  const result = useMemo(() => solveMaxPrice(scenario, stateProfile(scenario.state)), [scenario]);
  const { listings, error, retry, verify } = useListings(
    config, scenario.state, priceBand(result.maxPrice),
  );

  // The feed may lag a frame behind the sliders; the headline price never does.
  const feedScenario = useDeferredValue(scenario);
  const matchResult = useMemo(() => {
    if (!listings) return null;
    const maxPrices = new Map<string, number>();
    const maxPriceFor = (state: string) => {
      let price = maxPrices.get(state);
      if (price === undefined) {
        price = solveMaxPrice(feedScenario, stateProfile(state)).maxPrice;
        maxPrices.set(state, price);
      }
      return price;
    };
    // If a live search fell back to sample data, its homes are spread over many states.
    const filter =
      live && listings.source === "sample" ? { ...feedScenario, state: "ALL" } : feedScenario;
    return matchProperties(listings.properties, filter, maxPriceFor, sort);
  }, [listings, feedScenario, sort, live]);

  const savedIds = useMemo(() => new Set(deals.map((d) => d.id)), [deals]);

  const stateOptions = useMemo(() => {
    if (live) return STATES;
    const available = new Set(listings?.properties.map((p) => p.state));
    return [
      { code: "ALL", name: "All sample states" },
      ...STATES.filter((s) => available.has(s.code) || s.code === scenario.state),
    ];
  }, [live, listings, scenario.state]);

  const groups = useMemo<PropertyGroup[]>(() => {
    const matched = matchResult?.matches.map((m) => m.property) ?? [];
    const matchedIds = new Set(matched.map((p) => p.id));
    return [
      { label: "Saved deals", kind: "deal", properties: deals.map((d) => d.property) },
      { label: "Matches", kind: "listing", properties: matched },
      {
        label: "Other listings",
        kind: "listing",
        properties: listings?.properties.filter((p) => !matchedIds.has(p.id)) ?? [],
      },
    ];
  }, [deals, matchResult, listings]);

  const selected = useMemo(() => {
    if (selection?.kind === "deal") {
      const deal = deals.find((d) => d.id === selection.id);
      if (deal) return { kind: "deal" as const, property: deal.property, scenario: deal.scenario };
    }
    const chosen = selection && listings?.properties.find((p) => p.id === selection.id);
    const property = chosen || matchResult?.matches[0]?.property || listings?.properties[0];
    if (property) return { kind: "listing" as const, property, scenario };
    const [deal] = deals;
    return deal ? { kind: "deal" as const, property: deal.property, scenario: deal.scenario } : null;
  }, [selection, deals, listings, matchResult, scenario]);

  const changeScenario = (patch: Partial<Scenario>) =>
    scenarioStore.set({
      scenario: { ...scenario, ...patch },
      rateIsCustom: rateIsCustom || patch.annualRate !== undefined,
    });

  const save = (property: Property, terms: Scenario) =>
    void saveDeal({ id: property.id, property, scenario: terms, holdPlan: plan, savedAt: Date.now() });

  const openSimulator = (kind: "listing" | "deal", id: string) => {
    selectProperty(kind, id);
    setView("simulator");
  };
  const selectProperty = (kind: "listing" | "deal", id: string) => {
    setSelection({ kind, id });
    const deal = kind === "deal" && deals.find((d) => d.id === id);
    if (deal) holdPlanStore.set(deal.holdPlan);
  };

  const isSample = listings?.source === "sample";

  return (
    <div className="mx-auto max-w-7xl px-4 pt-[env(safe-area-inset-top)] pb-28 lg:pb-12">
      <ServiceWorker />
      <header className="flex items-center justify-between gap-3 py-4">
        <h1 className="text-xl font-bold tracking-tight">
          Reverse<span className="text-primary">RE</span>
        </h1>
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:static lg:rounded-full lg:border lg:p-1"
        >
          <ul className="grid grid-cols-4 lg:flex">
            {VIEWS.map(({ id, label, icon: Icon }) => {
              const current = view === id;
              // Desktop keeps the budget visible, so its tab is hidden and Matches stands in.
              const currentOnDesktop = current || (id === "matches" && view === "budget");
              return (
                <li key={id} className={cn(id === "budget" && "lg:hidden")}>
                  <button
                    type="button" onClick={() => setView(id)} aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex w-full flex-col items-center gap-1 py-2.5 text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                      "lg:flex-row lg:gap-2 lg:rounded-full lg:px-4 lg:py-2 lg:text-sm",
                      current && "font-semibold text-primary",
                      currentOnDesktop && "lg:bg-muted lg:text-foreground",
                    )}
                  >
                    <Icon className="size-5 lg:size-4" aria-hidden="true" />
                    {label}{id === "saved" && deals.length > 0 && ` (${deals.length})`}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        <InstallPrompt />
      </header>

      {listings && (
        <p className={cn("mb-4 text-sm", listings.warning ? "text-shortfall" : "text-muted-foreground")}>
          {listings.warning ??
            (isSample
              ? "Sample data: invented homes with plausible numbers. Add a RentCast key for live listings."
              : `RentCast listings, updated ${shortDate(listings.fetchedAt)}.`)}
        </p>
      )}

      <div className="lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <section aria-label="Budget" className={cn("lg:block", view !== "budget" && "hidden")}>
          <BudgetPanel
            scenario={scenario} result={result} config={config} rateIsCustom={rateIsCustom}
            stateOptions={stateOptions} matchCount={matchResult?.matches.length ?? null}
            onChange={changeScenario}
            onUseCurrentRate={() =>
              config &&
              scenarioStore.set({
                scenario: { ...scenario, annualRate: config.rate.rate },
                rateIsCustom: false,
              })
            }
            onShowMatches={() => setView("matches")}
          />
        </section>
        <main className={cn(view === "budget" && "hidden lg:block")}>
          {(view === "matches" || view === "budget") && (
            <MatchesView
              result={matchResult} scenario={feedScenario} sort={sort} live={live && !isSample}
              error={error ?? (configFailed ? "The server did not respond. Check your connection and reload." : null)}
              savedIds={savedIds} onSort={setSort}
              onRetry={() => (configFailed ? window.location.reload() : retry())}
              onToggleSave={(property) =>
                savedIds.has(property.id) ? void removeDeal(property.id) : save(property, scenario)
              }
              onSimulate={(property) => openSimulator("listing", property.id)}
              onVerify={verify} onLowerDscr={() => changeScenario({ minDscr: 0.6 })}
            />
          )}
          {view === "simulator" && (
            <SimulatorView
              groups={groups} selected={selected} plan={plan}
              isSaved={selected !== null && savedIds.has(selected.property.id)}
              onSelect={selectProperty}
              onPlanChange={(patch) => holdPlanStore.set({ ...plan, ...patch })}
              onSave={() => selected && save(selected.property, selected.scenario)}
            />
          )}
          {view === "saved" && (
            <SavedView
              deals={deals} unsynced={unsynced} onRemove={(id) => void removeDeal(id)}
              onSimulate={(deal) => openSimulator("deal", deal.id)} onBrowse={() => setView("matches")}
            />
          )}
        </main>
      </div>
    </div>
  );
}
