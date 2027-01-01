import { cn } from "cn";
import { Check, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { dscrLabel } from "@/lib/format";

export function DscrBadge({ dscr }: { dscr: number }) {
  const covers = dscr >= 1;
  const Icon = covers ? Check : TriangleAlert;
  return (
    <Badge
      className={cn(
        "px-2.5 py-1 text-sm font-semibold text-[#04140d] tabular-nums",
        covers ? "bg-gain" : "bg-shortfall",
      )}
    >
      <Icon aria-hidden="true" />
      DSCR {dscrLabel(dscr)}
      <span className="sr-only">{covers ? ", rent covers PITIA" : ", rent falls short of PITIA"}</span>
    </Badge>
  );
}
