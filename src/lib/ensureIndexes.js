
// REFERENCE: This file is provided as an example for creating indexes.
// Students must add a similar index for the Book collection as required in the exam.
import { getClientPromise } from "@/lib/mongodb";
import bcrypt from "bcrypt";

export async function ensureIndexes() {
  const client = await getClientPromise();
  const db = client.db("library");

  // User indexes
  const userCollection = db.collection("users");
  await userCollection.createIndex({ username: 1 }, { unique: true });
  await userCollection.createIndex({ email: 1 }, { unique: true });

  // Book indexes
  const bookCollection = db.collection("books");
  await bookCollection.createIndex({ title: 1 });
  await bookCollection.createIndex({ author: 1 });

  // Seed required test users
  const adminEmail = "admin@test.com";
  const userEmail = "user@test.com";

  const existingAdmin = await userCollection.findOne({ email: adminEmail });
  if (!existingAdmin) {
    await userCollection.insertOne({
      username: "admin",
      email: adminEmail,
      password: await bcrypt.hash("admin123", 10),
      firstname: "Admin",
      lastname: "User",
      role: "ADMIN",
      status: "ACTIVE"
    });
  }

  const existingUser = await userCollection.findOne({ email: userEmail });
  if (!existingUser) {
    await userCollection.insertOne({
      username: "user",
      email: userEmail,
      password: await bcrypt.hash("user123", 10),
      firstname: "Regular",
      lastname: "User",
      role: "USER",
      status: "ACTIVE"
    });
  }

  return { message: "Indexes ensured and test users seeded" };
}