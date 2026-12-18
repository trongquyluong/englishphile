import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { vocabularyOwnerHeader } from "./sync";

export function vocabularyProgressJson(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function withVocabularyProgressUser(request: Request, run: (userId: string) => Promise<Response>) {
  try {
    const user = await getCurrentUser();
    const owner = request.headers.get(vocabularyOwnerHeader);
    if (!user || (owner !== null && owner !== user.id)) {
      return vocabularyProgressJson({ error: "Hãy đăng nhập để đồng bộ tiến độ từ vựng." }, 401);
    }
    return await run(user.id);
  } catch {
    return vocabularyProgressJson({ error: "Tạm thời chưa thể đồng bộ tiến độ từ vựng." }, 503);
  }
}
