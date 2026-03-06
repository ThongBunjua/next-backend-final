// Borrow Requests
import corsHeaders from "@/lib/cors";
import { verifyToken, requireRole } from "@/lib/auth";
import { getClientPromise } from "@/lib/mongodb";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

export async function OPTIONS(req) {
  return new Response(null, { status: 200, headers: corsHeaders });
}

export async function GET(req) {
  // Must be authenticated
  const authErr = requireRole(req);
  if (authErr) return authErr;

  const decoded = verifyToken(req);
  const isAdmin = decoded?.role === "ADMIN";

  try {
    const client = await getClientPromise();
    const db = client.db("library");

    // Build pipeline to join book info
    const pipeline = [];

    // Non-admin only see their own requests
    if (!isAdmin) {
      pipeline.push({ $match: { userId: decoded.id.toString() } });
    }

    pipeline.push(
      {
        $addFields: {
          bookObjectId: {
            $cond: {
              if: { $regexMatch: { input: "$bookId", regex: "^[0-9a-fA-F]{24}$" } },
              then: { $toObjectId: "$bookId" },
              else: null
            }
          }
        }
      },
      {
        $lookup: {
          from: "books",
          localField: "bookObjectId",
          foreignField: "_id",
          as: "book"
        }
      },
      {
        $unwind: { path: "$book", preserveNullAndEmptyArrays: true }
      }
    );

    if (isAdmin) {
      pipeline.push(
        {
          $addFields: {
            userObjectId: {
              $cond: {
                if: { $regexMatch: { input: "$userId", regex: "^[0-9a-fA-F]{24}$" } },
                then: { $toObjectId: "$userId" },
                else: null
              }
            }
          }
        },
        {
          $lookup: {
            from: "users",
            localField: "userObjectId",
            foreignField: "_id",
            as: "user"
          }
        },
        {
          $unwind: { path: "$user", preserveNullAndEmptyArrays: true }
        }
      );
    }

    pipeline.push({ $sort: { createdAt: -1 } });

    const requests = await db.collection("borrows").aggregate(pipeline).toArray();
    return NextResponse.json(requests, { headers: corsHeaders });
  } catch (err) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500, headers: corsHeaders });
  }
}

export async function POST(req) {
  // Only authenticated USERS (not ADMIN) can create borrow requests
  const authErr = requireRole(req);
  if (authErr) return authErr;

  const decoded = verifyToken(req);
  if (decoded?.role === "ADMIN") {
    return NextResponse.json({ message: "Forbidden: Admin cannot create borrow requests" }, { status: 403, headers: corsHeaders });
  }

  try {
    const data = await req.json();
    const { bookId, targetDate } = data;

    if (!bookId || !targetDate) {
      return NextResponse.json({ message: "bookId and targetDate are required" }, { status: 400, headers: corsHeaders });
    }

    const borrowRequest = {
      userId: decoded.id.toString(),
      bookId: bookId,
      createdAt: new Date(),
      targetDate: new Date(targetDate),
      status: "INIT"
    };

    const client = await getClientPromise();
    const db = client.db("library");
    const result = await db.collection("borrows").insertOne(borrowRequest);

    return NextResponse.json({ ...borrowRequest, _id: result.insertedId }, { status: 201, headers: corsHeaders });
  } catch (err) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500, headers: corsHeaders });
  }
}

export async function PATCH(req) {
  // Status update: ADMIN can update to any status; USER can only CANCEL-USER their own INIT requests
  const authErr = requireRole(req);
  if (authErr) return authErr;

  const decoded = verifyToken(req);
  const isAdmin = decoded?.role === "ADMIN";

  try {
    const data = await req.json();
    const { requestId, status } = data;

    if (!requestId || !status) {
      return NextResponse.json({ message: "requestId and status are required" }, { status: 400, headers: corsHeaders });
    }

    const validStatuses = ["INIT", "CLOSE-NO-AVAILABLE-BOOK", "ACCEPTED", "CANCEL-ADMIN", "CANCEL-USER"];
    if (!validStatuses.includes(status)) {
      return NextResponse.json({ message: "Invalid status" }, { status: 400, headers: corsHeaders });
    }

    const client = await getClientPromise();
    const db = client.db("library");

    let query = { _id: new ObjectId(requestId) };

    if (!isAdmin) {
      // Non-admin can only cancel their own INIT requests
      if (status !== "CANCEL-USER") {
        return NextResponse.json({ message: "Forbidden" }, { status: 403, headers: corsHeaders });
      }
      query.userId = decoded.id.toString();
      query.status = "INIT";
    }

    const result = await db.collection("borrows").findOneAndUpdate(
      query,
      { $set: { status, updatedAt: new Date() } },
      { returnDocument: "after" }
    );

    if (!result) {
      return NextResponse.json({ message: "Request not found or cannot be updated" }, { status: 404, headers: corsHeaders });
    }
    return NextResponse.json(result, { headers: corsHeaders });
  } catch (err) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500, headers: corsHeaders });
  }
}
