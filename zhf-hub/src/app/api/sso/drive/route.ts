import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { STAFF_COOKIE, eventsScopeAllows, signSession } from "@/lib/session";

/**
 * Sign-in from the Drive dashboard ("Impact Hub" tab).
 *
 * The Drive posts a one-minute token (HS256, DRIVE_SSO_SECRET, issuer "zhf-drive", audience "zhf-hub")
 * into the Impact Hub frame — in the form body, so it never appears in a URL or log. The person is
 * matched to a ZHF Hub staff account by email:
 *  - existing account → signed in with its own ZHF Hub role (roles are managed in ZHF Hub);
 *  - turned-off account → refused;
 *  - no account yet → created (Drive admins become ADMIN, everyone else STAFF).
 * Who may open Impact Hub at all is decided in the Drive (Admin → per-person "Impact Hub" switch).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Each token works once (per server instance; tokens also expire after a minute).
const usedTokens = new Map<string, number>();

function page(status: number, title: string, message: string) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="font-family:system-ui,sans-serif;background:#f6f7f9;color:#1f2937;display:grid;place-items:center;min-height:90vh;margin:0">
<div style="max-width:28rem;padding:2rem;text-align:center"><h1 style="font-size:1.25rem;margin:0 0 .5rem">${title}</h1><p style="color:#4b5563;margin:0">${message}</p></div></body></html>`;
  return new NextResponse(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const secret = process.env.DRIVE_SSO_SECRET ?? "";
  if (secret.length < 32) return page(503, "Impact Hub isn't set up yet", "Sign-in from the Drive hasn't been configured. Please contact the administrator.");

  const form = await req.formData().catch(() => null);
  const token = String(form?.get("token") ?? "");
  const next = String(form?.get("next") ?? "/admin");

  let claims: { email?: unknown; name?: unknown; driveRole?: unknown; scope?: unknown; jti?: unknown; exp?: unknown };
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      issuer: "zhf-drive",
      audience: "zhf-hub",
      algorithms: ["HS256"],
      maxTokenAge: "2m",
    });
    claims = payload;
  } catch {
    return page(401, "Sign-in expired", "Please reload the page in the Drive to open Impact Hub again.");
  }

  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  const jti = typeof claims.jti === "string" ? claims.jti : "";
  if (!email || !jti) return page(400, "Sign-in failed", "The sign-in request was incomplete. Please reload the page in the Drive.");

  const now = Date.now();
  for (const [id, until] of usedTokens) if (until < now) usedTokens.delete(id);
  if (usedTokens.has(jti)) return page(401, "Sign-in expired", "Please reload the page in the Drive to open Impact Hub again.");
  usedTokens.set(jti, now + 5 * 60_000);

  let user = await db.user.findUnique({ where: { email } });
  if (user && !user.active) {
    return page(403, "Your ZHF Hub account is turned off", "Ask a ZHF Hub administrator to turn it back on under Settings → Staff accounts.");
  }
  // "events" = opened from the Drive's Events tab by someone without Impact Hub: the session is
  // limited to the event and check-in screens, whatever their ZHF Hub role.
  const eventsOnly = claims.scope === "events";
  if (!user) {
    const name = (typeof claims.name === "string" && claims.name.trim()) || email;
    user = await db.user.create({
      data: {
        email,
        name: name.slice(0, 120),
        // events-only people start as Staff; Drive admins opening Impact Hub start as Admin
        role: claims.driveRole === "admin" && !eventsOnly ? "ADMIN" : "STAFF",
        // never used: they sign in through the Drive (an admin can set a password later if needed)
        passwordHash: await hashPassword(randomBytes(24).toString("base64url")),
      },
    });
  }
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  let dest = next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
  if (eventsOnly && !eventsScopeAllows(dest)) dest = "/admin/events";
  const res = NextResponse.redirect(new URL(dest, req.url), 303);
  const session = { kind: "staff" as const, userId: user.id, role: user.role, name: user.name, ...(eventsOnly ? { scope: "events" as const } : {}) };
  res.cookies.set(STAFF_COOKIE, await signSession(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
