import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";
import corsHeaders from "@/lib/cors";

const JWT_SECRET = process.env.JWT_SECRET || "mydefaulyjwtsecret";

/**
 * Verifies the JWT token from the request cookie.
 * Returns the decoded payload or null if invalid/missing.
 */
export function verifyToken(req) {
  try {
    const cookieHeader = req.headers.get("cookie") || "";
    const cookies = Object.fromEntries(
      cookieHeader.split(";").map((c) => {
        const [k, ...v] = c.trim().split("=");
        return [k, v.join("=")];
      })
    );
    const token = cookies["token"];
    if (!token) return null;
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

/**
 * Checks authentication and optional role requirement.
 * Returns a NextResponse (401 or 403) if check fails, or null if OK.
 */
export function requireRole(req, role = null) {
  const decoded = verifyToken(req);
  if (!decoded) {
    return NextResponse.json(
      { message: "Unauthorized" },
      { status: 401, headers: corsHeaders }
    );
  }
  if (role && decoded.role !== role) {
    return NextResponse.json(
      { message: "Forbidden" },
      { status: 403, headers: corsHeaders }
    );
  }
  return null;
}
