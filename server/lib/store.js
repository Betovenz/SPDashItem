import { MongoClient } from "mongodb";
import crypto from "node:crypto";

// Render's free web service has no persistent disk, so channels (and the Shopee
// session cookies they hold) live in MongoDB Atlas's free tier instead of a local
// JSON file. Set MONGODB_URI in the environment; falls back to a local mongod for
// anyone who happens to run one, but there's no local-file fallback anymore.
const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const client = new MongoClient(uri);
let dbPromise;

async function getCollection() {
  if (!dbPromise) dbPromise = client.connect().then(() => client.db("dbshopee01"));
  const db = await dbPromise;
  return db.collection("channels");
}

// Fields kept server-side only, never sent to the browser: cookie
function toPublic(doc) {
  const { cookie, _id, ...rest } = doc;
  return { id: _id, ...rest };
}

export async function listChannels() {
  const col = await getCollection();
  const docs = await col.find({}).sort({ added_at: 1 }).toArray();
  return docs.map(toPublic);
}

export async function listChannelsWithCookies() {
  const col = await getCollection();
  const docs = await col.find({}).toArray();
  return docs.map(({ _id, ...rest }) => ({ id: _id, ...rest }));
}

export async function getChannel(id) {
  const col = await getCollection();
  const doc = await col.findOne({ _id: id });
  return doc ? { id: doc._id, ...doc } : null;
}

export async function addChannel({ label, cookie, profile }) {
  const col = await getCollection();
  const entry = {
    _id: crypto.randomUUID(),
    label: label || profile?.name || "ช่องใหม่",
    cookie,
    name: profile?.name || "",
    affiliate_id: profile?.affiliate_id || "",
    added_at: new Date().toISOString(),
    last_checked_at: new Date().toISOString(),
    status: "ok",
  };
  await col.insertOne(entry);
  return toPublic(entry);
}

export async function updateChannel(id, patch) {
  const col = await getCollection();
  const result = await col.findOneAndUpdate({ _id: id }, { $set: patch }, { returnDocument: "after" });
  const doc = result?.value ?? result;
  return doc ? toPublic(doc) : null;
}

export async function removeChannel(id) {
  const col = await getCollection();
  const result = await col.deleteOne({ _id: id });
  return result.deletedCount > 0;
}
