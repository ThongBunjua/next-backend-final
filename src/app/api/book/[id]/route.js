// Book CRUD — get, update, soft-delete by id
import corsHeaders from "@/lib/cors";
import { verifyToken, requireRole } from "@/lib/auth";
import { getClientPromise } from "@/lib/mongodb";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

function isValidId(id) {
  try { return ObjectId.isValid(id) && String(new ObjectId(id)) === id; }
  catch { return false; }
}

export async function OPTIONS(req) {
  return new Response(null, { status: 200, headers: corsHeaders });
}

export async function GET(req, { params }) {
  const authErr = requireRole(req);
  if (authErr) return authErr;

  const decoded = verifyToken(req);
  const isAdmin = decoded?.role === "ADMIN";
  const { id } = await params;

  if (!isValidId(id)) {
    return NextResponse.json({ message: "Invalid ID" }, { status: 400, headers: corsHeaders });
  }

  try {
    const client = await getClientPromise();
    const db = client.db("library");
    const book = await db.collection("books").findOne({ _id: new ObjectId(id) });

    if (!book) return NextResponse.json({ message: "Book not found" }, { status: 404, headers: corsHeaders });
    // Non-admin cannot see deleted books
    if (!isAdmin && book.status === "DELETED") {
      return NextResponse.json({ message: "Book not found" }, { status: 404, headers: corsHeaders });
    }
    return NextResponse.json(book, { headers: corsHeaders });
  } catch (err) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500, headers: corsHeaders });
  }
}

export async function PATCH(req, { params }) {
  const authErr = requireRole(req, "ADMIN");
  if (authErr) return authErr;

  const { id } = await params;
  if (!isValidId(id)) {
    return NextResponse.json({ message: "Invalid ID" }, { status: 400, headers: corsHeaders });
  }

  try {
    const data = await req.json();
    const { title, author, quantity, location } = data;

    const updateFields = {};
    if (title !== undefined) updateFields.title = title;
    if (author !== undefined) updateFields.author = author;
    if (quantity !== undefined) updateFields.quantity = parseInt(quantity) || 0;
    if (location !== undefined) updateFields.location = location;
    updateFields.updatedAt = new Date();

    const client = await getClientPromise();
    const db = client.db("library");
    const result = await db.collection("books").findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updateFields },
      { returnDocument: "after" }
    );

    if (!result) return NextResponse.json({ message: "Book not found" }, { status: 404, headers: corsHeaders });
    return NextResponse.json(result, { headers: corsHeaders });
  } catch (err) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500, headers: corsHeaders });
  }
}

export async function DELETE(req, { params }) {
  const authErr = requireRole(req, "ADMIN");
  if (authErr) return authErr;

  const { id } = await params;
  if (!isValidId(id)) {
    return NextResponse.json({ message: "Invalid ID" }, { status: 400, headers: corsHeaders });
  }

  try {
    const client = await getClientPromise();
    const db = client.db("library");
    const result = await db.collection("books").findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { status: "DELETED", deletedAt: new Date() } },
      { returnDocument: "after" }
    );

    if (!result) return NextResponse.json({ message: "Book not found" }, { status: 404, headers: corsHeaders });
    return NextResponse.json({ message: "Book deleted", book: result }, { headers: corsHeaders });
  } catch (err) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500, headers: corsHeaders });
  }
}
