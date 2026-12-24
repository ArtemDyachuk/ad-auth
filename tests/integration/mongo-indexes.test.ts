import assert from "node:assert/strict";
import test from "node:test";
import { MongoClient } from "mongodb";
import { mongoDatabase } from "@ad-auth/server";

function mongoRoot() {
  const value = process.env.MONGODB_URI?.trim() || "mongodb://127.0.0.1:27017";
  const url = new URL(value);
  url.pathname = "";
  url.search = "";
  return url.toString().replace(/\/$/, "");
}

const host = mongoRoot();

async function mongoAvailable() {
  const client = new MongoClient(host, { serverSelectionTimeoutMS: 500 });
  try {
    await client.connect();
    await client.db("ad_auth_index_probe").command({ ping: 1 });
    return true;
  } catch {
    return false;
  } finally {
    await client.close().catch(() => undefined);
  }
}

test("mongoDatabase waits for a connection before creating the unique TOTP index", async (t) => {
  if (!await mongoAvailable()) {
    t.skip("MongoDB is not available");
    return;
  }

  const name = "ad_auth_indexes_" + Date.now();
  const client = new MongoClient(host.replace(/\/$/, "") + "/" + name);
  t.after(async () => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await client.connect();
    await client.db().dropDatabase().catch(() => undefined);
    await client.close();
  });

  mongoDatabase(client, { transaction: false });
  const db = client.db();
  const deadline = Date.now() + 5000;
  let unique = false;
  while (Date.now() < deadline) {
    const indexes = await db.collection("twoFactor").indexes().catch(() => []);
    unique = indexes.some((index) => index.key?.userId === 1 && index.unique === true);
    if (unique) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(unique, true);
});
