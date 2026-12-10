import { handleReplay } from "@/lib/api-replay.mjs";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleReplay(request);
}
