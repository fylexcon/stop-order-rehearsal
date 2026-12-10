import { handleFeedback, feedbackEnabled } from "@/lib/feedback.mjs";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleFeedback(request);
}

export async function GET() {
  return Response.json({ enabled: feedbackEnabled() });
}
