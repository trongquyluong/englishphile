export async function requireSuccess(response: Response) {
  if (response.ok) return response;
  const body = await response.json().catch(() => null) as { error?: string } | null;
  throw new Error(body?.error ?? "Không thể gửi dữ liệu. Hãy thử lại.");
}

export function sendPilot(url: string, body: unknown) {
  return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then(requireSuccess);
}

export function requestError(error: unknown) {
  return error instanceof TypeError
    ? "Mất kết nối. Dữ liệu đang giữ trong trang này. Hãy thử gửi lại khi có mạng."
    : error instanceof Error ? error.message : "Chưa thể hoàn tất. Hãy thử lại.";
}
