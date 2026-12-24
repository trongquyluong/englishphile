import { mistakeEdit, mistakeId } from "@/lib/mistakes/contracts";
import { mistakeResponse, withMistakeUser } from "@/lib/mistakes/http.server";
import { editMistake } from "@/lib/mistakes/store.server";
import { readBoundedJson } from "@/lib/security/request-body";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withMistakeUser(async userId => {
    const { id } = await params;
    if (!mistakeId.safeParse(id).success) return mistakeResponse({ error: "Không tìm thấy câu đã lưu." }, 404);
    const body = mistakeEdit.safeParse(await readBoundedJson(request, 4096).catch(() => null));
    if (!body.success) return mistakeResponse({ error: "Thông tin chưa hợp lệ. Ghi chú tối đa 500 ký tự." }, 400);
    const result = await editMistake(userId, id, body.data);
    if (result === "missing") return mistakeResponse({ error: "Không tìm thấy câu đã lưu." }, 404);
    if (result === "stale") return mistakeResponse({ error: "Câu này vừa được cập nhật. Hãy thử lại." }, 409);
    return mistakeResponse({ saved: true });
  }, true);
}
