import { getMortgageRate } from "@/lib/providers/fred";
import { isLive } from "@/lib/providers";
import type { AppConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const config: AppConfig = { live: isLive(), rate: await getMortgageRate() };
  return Response.json(config);
}
