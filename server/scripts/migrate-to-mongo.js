// One-time migration: copies the channels that used to live in data/channels.json
// (from before the MongoDB switch) into MongoDB Atlas, preserving their ids so
// nothing needs to be re-added by hand. Safe to run more than once — upserts by id.
import { readFile } from "node:fs/promises";
import path from "node:path";
import dns from "node:dns";
import { MongoClient } from "mongodb";

// This machine's default DNS server doesn't answer the SRV queries mongodb+srv://
// needs (Node's resolver only — the OS resolver handles it fine). Only matters for
// running this script locally; Render's own DNS resolves it without any of this.
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const FILE = path.resolve(import.meta.dirname, "..", "..", "data", "channels.json");
const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("Set MONGODB_URI first, e.g.:\n  MONGODB_URI=mongodb+srv://... node server/scripts/migrate-to-mongo.js");
  process.exit(1);
}

const channels = JSON.parse(await readFile(FILE, "utf-8"));
const client = new MongoClient(uri);
await client.connect();
const col = client.db("dbshopee01").collection("channels");

for (const { id, ...rest } of channels) {
  await col.updateOne({ _id: id }, { $set: rest }, { upsert: true });
  console.log(`migrated ${id} (${rest.label || rest.name})`);
}
console.log(`done — migrated ${channels.length} channel(s) into MongoDB.`);
await client.close();
