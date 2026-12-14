import { assertLocalRequest, callDrupal, errorResponse, readJson } from "@/lib/drupal.server.mjs";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertLocalRequest(request);
    const result = await callDrupal(await readJson(request), { signal: request.signal });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
