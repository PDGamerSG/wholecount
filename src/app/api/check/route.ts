import { checkFamily, viewFor } from "@/engine/check";
import { checkRequest } from "@/engine/input";

/**
 * Runs one family check and returns only what the viewer may see. Nothing is stored or logged.
 * In a real service the viewer comes from the signed-in session and the shares from the database.
 * They are taken from the request here only because this demo has no accounts.
 */
export async function POST(request: Request): Promise<Response> {
  const headers = { "cache-control": "no-store" };
  const body = await request.json().catch(() => undefined);
  const parsed = checkRequest.safeParse(body);
  if (!parsed.success) {
    // Paths only. Values could be someone's account details.
    const where = parsed.error.issues.slice(0, 5).map((i) => i.path.join(".") || "request");
    return Response.json({ error: "The request does not match the expected format.", where }, { status: 400, headers });
  }
  const { viewerId, family, answers, shares } = parsed.data;
  return Response.json(viewFor(viewerId, checkFamily(family, answers), shares), { headers });
}
