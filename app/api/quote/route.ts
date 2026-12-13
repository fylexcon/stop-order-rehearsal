import { handleQuote } from "@/lib/api-quote.mjs";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleQuote(request);
}
