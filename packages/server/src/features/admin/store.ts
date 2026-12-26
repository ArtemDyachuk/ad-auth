import type { Db } from "mongodb";
import type {
  AdminAuthMethod,
  AdminAuthOverview,
  AdminSignInMethod,
  AdminUserDetail,
  AdminUserSummary,
  AdminUsersPage,
} from "@ad-auth/core";

import { asIso, asStringId, escapeRegex, userIdFilter } from "./ids.ts";

const USER_PROJECTION = {
  name: 1,
  email: 1,
  emailVerified: 1,
  createdAt: 1,
  twoFactorEnabled: 1,
  lastSignInAt: 1,
  lastSignInMethod: 1,
};

const SIGN_IN_METHODS = new Set<AdminSignInMethod>(["password", "google", "apple", "passkey"]);

const overviewIndexes = new WeakMap<Db, Promise<void>>();

async function ensureOverviewIndexes(db: Db) {
  let ready = overviewIndexes.get(db);
  if (!ready) {
    ready = Promise.all([
      db.collection("user").createIndex({ createdAt: -1 }, { name: "user_createdAt_idx" }),
      db.collection("session").createIndex({ userId: 1 }, { name: "session_userId_idx" }),
    ]).then(() => undefined);
    overviewIndexes.set(db, ready);
  }
  await ready;
}

function startOfUtcDay(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function startOfUtcWeek(now: Date) {
  const day = startOfUtcDay(now);
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() - (weekday - 1));
  return day;
}

function startOfUtcMonth(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function asSignInMethod(value: unknown): AdminSignInMethod | null {
  return typeof value === "string" && SIGN_IN_METHODS.has(value as AdminSignInMethod)
    ? value as AdminSignInMethod
    : null;
}

async function methodsForUsers(db: Db, userIds: string[]) {
  const empty = new Map<string, { methods: AdminAuthMethod[]; passkeyCount: number; hasPassword: boolean }>();
  if (!userIds.length) return empty;

  const idFilters = userIds.flatMap((id) => {
    const filter = userIdFilter(id).$in;
    return filter;
  });

  const [accounts, passkeys] = await Promise.all([
    db.collection("account").find(
      { userId: { $in: idFilters } },
      { projection: { userId: 1, providerId: 1 } },
    ).toArray(),
    db.collection("passkey").find(
      { userId: { $in: idFilters } },
      { projection: { userId: 1 } },
    ).toArray().catch(() => []),
  ]);

  const grouped = new Map<string, { providers: Set<string>; passkeyCount: number }>();
  for (const id of userIds) grouped.set(id, { providers: new Set(), passkeyCount: 0 });

  const resolveUserId = (value: unknown) => {
    const raw = asStringId(value);
    return userIds.find((id) => id === raw) ?? raw;
  };

  for (const account of accounts) {
    const userId = resolveUserId(account.userId);
    const entry = grouped.get(userId);
    if (entry && typeof account.providerId === "string") entry.providers.add(account.providerId);
  }
  for (const passkey of passkeys) {
    const userId = resolveUserId(passkey.userId);
    const entry = grouped.get(userId);
    if (entry) entry.passkeyCount += 1;
  }

  const result = new Map<string, { methods: AdminAuthMethod[]; passkeyCount: number; hasPassword: boolean }>();
  for (const [userId, entry] of grouped) {
    const hasPassword = entry.providers.has("credential");
    result.set(userId, {
      hasPassword,
      passkeyCount: entry.passkeyCount,
      methods: [
        { id: "password", linked: hasPassword },
        { id: "google", linked: entry.providers.has("google") },
        { id: "apple", linked: entry.providers.has("apple") },
        { id: "passkey", linked: entry.passkeyCount > 0, count: entry.passkeyCount },
      ],
    });
  }
  return result;
}

async function sessionCounts(db: Db, userIds: string[]) {
  const counts = new Map<string, number>(userIds.map((id) => [id, 0]));
  if (!userIds.length) return counts;
  const idFilters = userIds.flatMap((id) => userIdFilter(id).$in);
  const rows = await db.collection("session").aggregate<{ _id: unknown; count: number }>([
    { $match: { userId: { $in: idFilters }, expiresAt: { $gt: new Date() } } },
    { $group: { _id: "$userId", count: { $sum: 1 } } },
  ]).toArray();
  for (const row of rows) {
    const raw = asStringId(row._id);
    const userId = userIds.find((id) => id === raw) ?? raw;
    counts.set(userId, (counts.get(userId) ?? 0) + row.count);
  }
  return counts;
}

function toSummary(
  user: Record<string, unknown>,
  methods: { methods: AdminAuthMethod[]; passkeyCount: number; hasPassword: boolean } | undefined,
  activeSessionCount: number,
): AdminUserSummary {
  const twoFactorEnabled = user.twoFactorEnabled === true;
  const linked = methods?.methods ?? [
    { id: "password", linked: false },
    { id: "google", linked: false },
    { id: "apple", linked: false },
    { id: "passkey", linked: false, count: 0 },
  ];
  return {
    id: asStringId(user._id ?? user.id),
    name: typeof user.name === "string" ? user.name : "",
    email: typeof user.email === "string" ? user.email : "",
    createdAt: asIso(user.createdAt) ?? "",
    emailVerified: user.emailVerified === true,
    methods: [...linked, { id: "totp", linked: twoFactorEnabled }],
    lastSignInAt: asIso(user.lastSignInAt),
    lastSignInMethod: asSignInMethod(user.lastSignInMethod),
    activeSessionCount,
  };
}

async function hydrateUsers(db: Db, users: Record<string, unknown>[]): Promise<AdminUserSummary[]> {
  const ids = users.map((user) => asStringId(user._id ?? user.id)).filter(Boolean);
  const [methods, sessions] = await Promise.all([
    methodsForUsers(db, ids),
    sessionCounts(db, ids),
  ]);
  return users.map((user) => {
    const id = asStringId(user._id ?? user.id);
    return toSummary(user, methods.get(id), sessions.get(id) ?? 0);
  });
}

export async function getAdminAuthOverview(db: Db, now = new Date()): Promise<AdminAuthOverview> {
  await ensureOverviewIndexes(db);
  const users = db.collection("user");
  const today = startOfUtcDay(now);
  const week = startOfUtcWeek(now);
  const month = startOfUtcMonth(now);
  const historyStart = new Date(today);
  historyStart.setUTCDate(historyStart.getUTCDate() - 29);

  const [totalUsers, registrationsToday, registrationsThisWeek, registrationsThisMonth, historyRows, recent] = await Promise.all([
    users.countDocuments(),
    users.countDocuments({ createdAt: { $gte: today } }),
    users.countDocuments({ createdAt: { $gte: week } }),
    users.countDocuments({ createdAt: { $gte: month } }),
    users.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: historyStart } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]).toArray(),
    users.find({}, { projection: USER_PROJECTION }).sort({ createdAt: -1 }).limit(8).toArray(),
  ]);

  const historyMap = new Map(historyRows.map((row) => [row._id, row.count]));
  const history = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(historyStart);
    date.setUTCDate(historyStart.getUTCDate() + index);
    const key = date.toISOString().slice(0, 10);
    return { date: key, count: historyMap.get(key) ?? 0 };
  });

  return {
    totalUsers,
    registrationsToday,
    registrationsThisWeek,
    registrationsThisMonth,
    history,
    recentUsers: await hydrateUsers(db, recent as Record<string, unknown>[]),
  };
}

export async function listAdminUsers(
  db: Db,
  { query = "", page = 1, pageSize = 20 }: { query?: string; page?: number; pageSize?: number } = {},
): Promise<AdminUsersPage> {
  const safePage = Math.max(1, Math.floor(page) || 1);
  const safeSize = Math.min(50, Math.max(1, Math.floor(pageSize) || 20));
  const trimmed = query.trim().slice(0, 120);
  const filter = trimmed
    ? {
        $or: [
          { email: { $regex: escapeRegex(trimmed), $options: "i" } },
          { name: { $regex: escapeRegex(trimmed), $options: "i" } },
        ],
      }
    : {};
  const users = db.collection("user");
  const [total, rows] = await Promise.all([
    users.countDocuments(filter),
    users.find(filter, { projection: USER_PROJECTION })
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeSize)
      .limit(safeSize)
      .toArray(),
  ]);
  return {
    users: await hydrateUsers(db, rows as Record<string, unknown>[]),
    page: safePage,
    pageSize: safeSize,
    total,
  };
}

export async function getAdminUser(db: Db, userId: string): Promise<AdminUserDetail | null> {
  if (!userId || userId.length > 64) return null;
  const user = await db.collection("user").findOne(
    { _id: { $in: userIdFilter(userId).$in } } as never,
    { projection: USER_PROJECTION },
  );
  if (!user) return null;
  const [summary] = await hydrateUsers(db, [user as Record<string, unknown>]);
  if (!summary) return null;
  const methods = summary.methods;
  return {
    ...summary,
    twoFactorEnabled: methods.some((method) => method.id === "totp" && method.linked),
    passkeyCount: methods.find((method) => method.id === "passkey")?.count ?? 0,
    hasPassword: methods.some((method) => method.id === "password" && method.linked),
  };
}

export async function findAdminUserEmail(db: Db, userId: string) {
  const user = await db.collection("user").findOne(
    { _id: { $in: userIdFilter(userId).$in } } as never,
    { projection: { email: 1, emailVerified: 1 } },
  );
  if (!user || typeof user.email !== "string") return null;
  return { email: user.email, emailVerified: user.emailVerified === true };
}

export async function revokeAdminUserSessions(db: Db, userId: string) {
  const result = await db.collection("session").deleteMany({ userId: userIdFilter(userId) });
  return result.deletedCount;
}
