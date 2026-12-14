import librarySpec from "@/generated/spec.json";
import { assertLocalRequest, errorResponse, readJson, RequestError } from "@/lib/drupal.server.mjs";
import { streamGeneration } from "@/lib/generation.server.mjs";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertLocalRequest(request);
    const body = await readJson(request, 16384);
    if (!body || typeof body.prompt !== "string" || !body.prompt.trim() || body.prompt.length > 4000 || Object.keys(body).some((key) => key !== "prompt")) throw new RequestError("Supply one prompt of at most 4000 characters.");
    return await streamGeneration(body.prompt, { librarySpec, signal: request.signal });
  } catch (error) { return errorResponse(error); }
}
