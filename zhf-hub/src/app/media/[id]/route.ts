import { db } from "@/lib/db";

/**
 * Uploaded pictures (see /admin/api/media). Public, like any image on the website. A picture never
 * changes once uploaded (a new upload gets a new address), so browsers and Vercel's CDN may keep it
 * for a year and the database is rarely asked twice.
 */
export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return new Response("Not found", { status: 404 });
  const file = await db.mediaFile.findUnique({ where: { id }, select: { data: true, contentType: true, size: true } });
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.data, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.size),
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
