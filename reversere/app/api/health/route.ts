import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    await db.run(sql`select 1`);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[health] database unavailable", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
