import { mongodbAdapter } from "@better-auth/mongo-adapter";
import type { BetterAuthOptions } from "better-auth";
import type { DBAdapter } from "@better-auth/core/db/adapter";
import type { Db, MongoClient } from "mongodb";

function sameIndexKey(left: unknown, right: Record<string, number>) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export async function ensureAuthIndexes(db: Db) {
  const twoFactor = db.collection("twoFactor");
  const userIdKey = { userId: 1 };
  const indexes = await twoFactor.indexes().catch((error: { codeName?: string }) => {
    if (error?.codeName === "NamespaceNotFound") return [];
    throw error;
  });
  for (const index of indexes) {
    if (index.name && index.name !== "_id_" && sameIndexKey(index.key, userIdKey) && index.unique !== true) {
      await twoFactor.dropIndex(index.name);
    }
  }
  const current = await twoFactor.indexes().catch((error: { codeName?: string }) => {
    if (error?.codeName === "NamespaceNotFound") return [];
    throw error;
  });
  if (!current.some((index) => sameIndexKey(index.key, userIdKey) && index.unique === true)) {
    await twoFactor.createIndex(userIdKey, { unique: true, name: "twoFactor_userId_uidx" });
  }
}

function deferMongoAdapter(
  load: () => Promise<DBAdapter<BetterAuthOptions>>,
  transaction: boolean,
): DBAdapter<BetterAuthOptions> {
  let real: DBAdapter<BetterAuthOptions> | undefined;
  const ready = () => load().then((adapter) => {
    real = adapter;
    return adapter;
  });
  const call = <K extends keyof DBAdapter<BetterAuthOptions>>(method: K) => {
    return (async (...args: unknown[]) => {
      const adapter = await ready();
      const value = adapter[method];
      if (typeof value !== "function") {
        throw new Error("Mongo adapter method is unavailable.");
      }
      return (value as (...inner: unknown[]) => unknown).apply(adapter, args);
    }) as DBAdapter<BetterAuthOptions>[K];
  };

  return {
    id: "mongodb-adapter",
    get options() {
      return real?.options ?? { adapterConfig: { transaction } };
    },
    create: call("create"),
    findOne: call("findOne"),
    findMany: call("findMany"),
    count: call("count"),
    update: call("update"),
    updateMany: call("updateMany"),
    delete: call("delete"),
    deleteMany: call("deleteMany"),
    consumeOne: call("consumeOne"),
    incrementOne: call("incrementOne"),
    transaction: call("transaction"),
  } as DBAdapter<BetterAuthOptions>;
}

export function mongoDatabase(
  client: MongoClient,
  { transaction = true } = {},
) {
  const db = client.db();
  let indexes: Promise<void> | undefined;
  const prepareIndexes = () => {
    indexes ??= client.connect()
      .then(() => ensureAuthIndexes(db))
      .catch((error: unknown) => {
        indexes = undefined;
        console.error("Authentication index setup failed.");
        throw error;
      });
    return indexes;
  };
  void prepareIndexes();

  return ((options: BetterAuthOptions) => {
    let adapter: Promise<DBAdapter<BetterAuthOptions>> | undefined;
    const load = () => adapter ??= prepareIndexes().then(() => (
      mongodbAdapter(db, { client, transaction })(options)
    ));
    void load();
    return deferMongoAdapter(load, transaction);
  }) satisfies NonNullable<BetterAuthOptions["database"]>;
}
