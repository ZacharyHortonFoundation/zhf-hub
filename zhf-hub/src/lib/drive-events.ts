// The Drive dashboard's view of events: a read-only feed it fetches (Overview card) and a signed
// "event changed" notice ZHF Hub sends when an event is published, canceled or moved, so the Drive
// can notify people with Events access. Both are signed with DRIVE_SSO_SECRET, each with its own
// audience so neither token can be used as the other (or as a sign-in token).
import { after } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./db";
import { driveOrigins } from "./embed";
import { fmtEventWhen } from "./utils";

const FEED_AUDIENCE = "zhf-hub-events";
const NOTICE_AUDIENCE = "zhf-drive-events";

function key() {
  const s = process.env.DRIVE_SSO_SECRET ?? "";
  return s.length >= 32 ? new TextEncoder().encode(s) : null;
}

/** Verifies the Drive's bearer token for the events feed. */
export async function verifyDriveFeedToken(authHeader: string | null) {
  const k = key();
  const token = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!k || !token) return false;
  try {
    await jwtVerify(token, k, { issuer: "zhf-drive", audience: FEED_AUDIENCE, algorithms: ["HS256"], maxTokenAge: "2m" });
    return true;
  } catch {
    return false;
  }
}

type FeedEvent = {
  id: string;
  slug: string;
  title: string;
  status: string;
  visibility: string;
  category: string;
  allDay: boolean;
  startAt: Date;
  endAt: Date | null;
  venueName: string | null;
  city: string | null;
  address: string | null;
  capacity: number | null;
  imageUrl: string | null;
};

/** Upcoming and still-running events (published or canceled, public and team), soonest first. */
export async function driveEventFeed(appUrl: string) {
  const since = new Date(Date.now() - 36 * 3600 * 1000);
  const rows: (FeedEvent & { _count: { attendees: number } })[] = await db.event.findMany({
    where: {
      status: { in: ["PUBLISHED", "CANCELED"] },
      OR: [{ startAt: { gte: since } }, { endAt: { gte: since } }],
    },
    orderBy: { startAt: "asc" },
    take: 100,
    select: {
      id: true, slug: true, title: true, status: true, visibility: true, category: true, allDay: true,
      startAt: true, endAt: true, venueName: true, city: true, address: true, capacity: true, imageUrl: true,
      _count: { select: { attendees: true } },
    },
  });
  return rows.map((e) => ({
    id: e.id,
    title: e.title,
    status: e.status,
    visibility: e.visibility,
    category: e.category,
    allDay: e.allDay,
    startAt: e.startAt.toISOString(),
    endAt: e.endAt?.toISOString() ?? null,
    when: fmtEventWhen(e),
    location: [e.venueName, e.city].filter(Boolean).join(", ") || null,
    imageUrl: e.imageUrl,
    registered: e._count.attendees,
    capacity: e.capacity,
    publicUrl: e.visibility === "PUBLIC" && e.status === "PUBLISHED" ? `${appUrl}/events/${e.slug}` : null,
    adminPath: `/admin/events/${e.id}`,
  }));
}

export type EventChange = "published" | "canceled" | "rescheduled";

/** What changed for the people who follow events: going live, being canceled, or moving date. */
export function eventChange(
  before: { status: string; startAt: Date; allDay: boolean } | null,
  after: { status: string; startAt: Date; allDay: boolean },
): EventChange | null {
  const live = (s: string) => s === "PUBLISHED";
  if (after.status === "CANCELED" && before?.status !== "CANCELED") return before && live(before.status) ? "canceled" : null;
  if (live(after.status) && (!before || !live(before.status))) return "published";
  if (before && live(after.status) && (before.startAt.getTime() !== after.startAt.getTime() || before.allDay !== after.allDay)) return "rescheduled";
  return null;
}

/** Tells the Drive (after the response is sent) so it can notify people with Events access. */
export function notifyDriveEventChange(
  event: { id: string; title: string; visibility: string; allDay: boolean; startAt: Date; endAt: Date | null; venueName: string | null; city: string | null },
  change: EventChange | null,
) {
  const k = key();
  const origin = driveOrigins().find((o) => o.startsWith("https://")) ?? driveOrigins()[0];
  if (!change || !k || !origin) return;
  after(async () => {
    try {
      const token = await new SignJWT({
        change,
        eventId: event.id,
        title: event.title,
        visibility: event.visibility,
        when: fmtEventWhen(event),
        location: [event.venueName, event.city].filter(Boolean).join(", ") || null,
      })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuer("zhf-hub")
        .setAudience(NOTICE_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime("2m")
        .sign(k);
      await fetch(`${origin}/api/impact/events-changed`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      console.warn("[ZHF Hub] could not notify the Drive about an event change:", (err as Error).message);
    }
  });
}
