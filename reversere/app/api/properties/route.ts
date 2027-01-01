import type { NextRequest } from "next/server";
import { isLive, searchListings } from "@/lib/providers";
import { listingQuerySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const query = listingQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!query.success) {
    return Response.json({ error: "Unknown state or price band." }, { status: 400 });
  }
  if (isLive() && query.data.state === "ALL") {
    return Response.json({ error: "Pick one state for live listings." }, { status: 400 });
  }
  return Response.json(await searchListings(query.data));
}
