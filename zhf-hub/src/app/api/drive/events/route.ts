import { NextResponse, type NextRequest } from "next/server";
import { driveEventFeed, verifyDriveFeedToken } from "@/lib/drive-events";
import { appUrl } from "@/lib/payments";

/**
 * Read-only feed of upcoming events for the Drive dashboard's Overview card (public and team-calendar
 * events). Server-to-server only: the Drive signs a one-minute token with the shared DRIVE_SSO_SECRET.
 * No attendee or donor details are included — just what a calendar needs.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!(await verifyDriveFeedToken(req.headers.get("authorization")))) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  return NextResponse.json({ events: await driveEventFeed(appUrl()) }, { headers: { "cache-control": "no-store" } });
}
