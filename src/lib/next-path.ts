/** Where to go after signing in: only back to an invitation or a confirmation, never to an address someone else chose. */
export function safeNext(value: unknown): string {
  const next = typeof value === "string" ? value : "";
  return /^\/unirse\/[0-9a-f]{32}$|^\/confirmar\/[\w-]{43}(\?next=%2Funirse%2F[0-9a-f]{32})?$/.test(next) ? next : "/";
}
