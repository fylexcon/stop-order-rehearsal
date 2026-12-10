import { handleSubscribe, subscribeEnabled } from "@/lib/feedback.mjs";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleSubscribe(request);
}

export async function GET() {
  return Response.json({ enabled: subscribeEnabled() });
}
