export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { scheduleBackups } = await import("./server/backup");
  const { getDb } = await import("./server/db");
  scheduleBackups(getDb);
}
