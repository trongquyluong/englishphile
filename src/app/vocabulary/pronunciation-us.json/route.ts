import pronunciations from "@/lib/vocabulary/pronunciation-us.json";

export const dynamic = "force-static";

export function GET() {
  return Response.json(pronunciations);
}
