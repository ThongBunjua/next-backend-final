// Book CRUD — list and create
import corsHeaders from "@/lib/cors";
import { verifyToken, requireRole } from "@/lib/auth";
import { getClientPromise } from "@/lib/mongodb";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

export async function OPTIONS(req) {
  return new Response(null, { status: 200, headers: corsHeaders });
}

export async function GET(req) {
  // All authenticated users can list books
  const authErr = requireRole(req);
  if (authErr) return authErr;

  const decoded = verifyToken(req);
  const isAdmin = decoded?.role === "ADMIN";

  const { searchParams } = new URL(req.url);
  const title = searchParams.get("title") || "";
  const author = searchParams.get("author") || "";

  const query = {};
  if (title) query.title = { $regex: title, $options: "i" };
  if (author) query.author = { $regex: author, $options: "i" };

  // Non-admin users cannot see deleted books
  if (!isAdmin) {
    query.status = { $ne: "DELETED" };
  }

  try {
    const client = await getClientPromise();
    const db = client.db("library");
    const books = await db.collection("books").find(query).toArray();
    return NextResponse.json(books, { headers: corsHeaders });
  } catch (err) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500, headers: corsHeaders });
  }
}

export async function POST(req) {
  // Only ADMIN can create books
  const authErr = requireRole(req, "ADMIN");
  if (authErr) return authErr;

  try {
    const data = await req.json();
    const { title, author, quantity, location } = data;

    if (!title || !author) {
      return NextResponse.json({ message: "Title and author are required" }, { status: 400, headers: corsHeaders });
    }

    const book = {
      title,
      author,
      quantity: parseInt(quantity) || 0,
      location: location || "",
      status: "ACTIVE",
      createdAt: new Date()
    };

    const client = await getClientPromise();
    const db = client.db("library");
    const result = await db.collection("books").insertOne(book);

    return NextResponse.json({ ...book, _id: result.insertedId }, { status: 201, headers: corsHeaders });
  } catch (err) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500, headers: corsHeaders });
  }
}
