/** Accept only same-origin paths; malformed or ambiguous destinations fall back. */
export function safeReturnDestination(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.length > 2048 || /[\\\u0000-\u001f\u007f]/.test(value)) return undefined;
  const path = value.split(/[?#]/, 1)[0];
  if (/%(?:2f|5c|00|0a|0d)/i.test(path)) return undefined;
  try {
    const url = new URL(value, "https://englishphile.invalid");
    if (url.origin !== "https://englishphile.invalid" || url.pathname.startsWith("//") || url.pathname.startsWith("/auth/")) return undefined;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return undefined;
  }
}

export function authUrl(
  path: "/auth/sign-in" | "/auth/sign-up" | "/auth/forgot-password",
  destination?: string,
  error?: string,
  notice?: string,
): string {
  const params = new URLSearchParams();
  const safe = safeReturnDestination(destination);
  if (safe) params.set("next", safe);
  if (error) params.set("error", error);
  if (notice) params.set("notice", notice);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function returnPath(path: string, params: Record<string, string | string[] | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, item);
  }
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}
