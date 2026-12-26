import { createHash } from "node:crypto";
import type { Db } from "mongodb";

const WINDOW_MS = 60_000;
const indexReady = new WeakMap<Db, Promise<void>>();

export function adminRateLimitKey(token: string, action = "request") {
  return createHash("sha256").update(`${token}:${action}`).digest("hex");
}

async function ensureRateLimitIndex(db: Db) {
  let ready = indexReady.get(db);
  if (!ready) {
    ready = db.collection("adminRateLimits").createIndex(
      { expiresAt: 1 },
      { name: "adminRateLimits_expiresAt_ttl", expireAfterSeconds: 0 },
    ).then(() => undefined);
    indexReady.set(db, ready);
  }
  await ready;
}

export async function consumeAdminRateLimit(
  db: Db,
  key: string,
  limit: number,
  windowMs = WINDOW_MS,
) {
  await ensureRateLimitIndex(db);
  const bucket = Math.floor(Date.now() / windowMs);
  const id = createHash("sha256").update(`${key}:${bucket}`).digest("hex");
  const expiresAt = new Date((bucket + 2) * windowMs);
  const counters = db.collection<{ _id: string; count: number; expiresAt: Date }>("adminRateLimits");
  try {
    const result = await counters.updateOne(
      { _id: id, count: { $lt: limit } },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true },
    );
    return result.modifiedCount === 1 || result.upsertedCount === 1;
  } catch (error) {
    if ((error as { code?: number })?.code !== 11000) throw error;
    const result = await counters.updateOne({ _id: id, count: { $lt: limit } }, { $inc: { count: 1 } });
    return result.modifiedCount === 1;
  }
}
