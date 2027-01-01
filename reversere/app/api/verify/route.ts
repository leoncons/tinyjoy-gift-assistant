import { getListingProvider } from "@/lib/providers";
import { verifySchema } from "@/lib/validation";

export async function POST(request: Request) {
  const input = verifySchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return Response.json({ error: "Invalid property." }, { status: 400 });
  }
  try {
    return Response.json(await getListingProvider().verify(input.data));
  } catch (error) {
    console.error("[verify] failed", error);
    return Response.json({ error: "RentCast did not respond. Try again later." }, { status: 502 });
  }
}
