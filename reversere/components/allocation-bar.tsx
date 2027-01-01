import type { CashAllocation } from "@/lib/engine/reverse";
import { percent, usd } from "@/lib/format";

const PARTS = [
  { key: "downPayment", label: "Down payment", color: "var(--series-down)" },
  { key: "closingCosts", label: "Closing costs", color: "var(--series-closing)" },
  { key: "reserves", label: "Reserves", color: "var(--series-reserves)" },
] as const;

/** Shows where each dollar of cash goes at the maximum price. */
export function AllocationBar({ allocation }: { allocation: CashAllocation }) {
  const total = PARTS.reduce((sum, { key }) => sum + allocation[key], 0);
  if (total <= 0) return null;
  const parts = PARTS.map((part) => ({
    ...part,
    amount: allocation[part.key],
    share: allocation[part.key] / total,
  })).filter((part) => part.amount > 0);

  return (
    <div>
      <div className="flex h-7 gap-0.5" aria-hidden="true">
        {parts.map((part) => (
          <div
            key={part.key}
            title={`${part.label}: ${usd(part.amount)} (${percent(part.share)})`}
            className="flex min-w-1 items-center rounded-sm pl-2 text-xs font-semibold text-[#06101f] transition-[flex-grow] duration-200"
            style={{ flexGrow: part.share, flexBasis: 0, background: part.color }}
          >
            {part.share > 0.14 && percent(part.share)}
          </div>
        ))}
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        {parts.map((part) => (
          <div key={part.key} className="flex items-center gap-2">
            <span className="size-2.5 rounded-xs" style={{ background: part.color }} aria-hidden="true" />
            <dt className="text-muted-foreground">{part.label}</dt>
            <dd className="ml-auto font-medium tabular-nums">{usd(part.amount)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
