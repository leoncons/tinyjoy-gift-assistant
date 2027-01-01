import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { savedDeals } from "@/lib/db/schema";
import { dealSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Context) {
  const { id } = await params;
  const deal = dealSchema.safeParse(await request.json().catch(() => null));
  if (!deal.success || deal.data.id !== id) {
    return Response.json({ error: "Invalid deal." }, { status: 400 });
  }
  const { property, scenario, holdPlan, savedAt } = deal.data;
  const db = await getDb();
  await db
    .insert(savedDeals)
    .values(deal.data)
    .onConflictDoUpdate({ target: savedDeals.id, set: { property, scenario, holdPlan, savedAt } });
  return Response.json(deal.data);
}

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  const db = await getDb();
  await db.delete(savedDeals).where(eq(savedDeals.id, id));
  return new Response(null, { status: 204 });
}
