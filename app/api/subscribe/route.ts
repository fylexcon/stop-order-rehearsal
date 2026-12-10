import { handleSubscribe, subscribeEnabled, formStatus } from "@/lib/feedback.mjs";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleSubscribe(request);
}

export async function GET(request: Request) {
  return formStatus(request, subscribeEnabled());
}
