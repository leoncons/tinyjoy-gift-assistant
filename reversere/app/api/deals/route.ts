import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { savedDeals } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await getDb();
  return Response.json(await db.select().from(savedDeals).orderBy(desc(savedDeals.savedAt)));
}
