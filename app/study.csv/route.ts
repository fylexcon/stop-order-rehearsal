import { studyCsv } from "@/lib/study.mjs";

export const dynamic = "force-static";

export function GET() {
  return new Response(studyCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="solana-stop-study.csv"',
    },
  });
}
