import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * Picture upload from the staff console (event and opportunity images). Any staff session may upload,
 * including events-only people from the Drive's Events tab. The browser shrinks pictures first; the
 * limit stays under Vercel's 4.5 MB request size. Returns { url: "/media/<id>" }.
 */
export const runtime = "nodejs";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const staff = await getStaff();
  if (!staff || staff.kind !== "staff") return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "No picture received." }, { status: 400 });
  if (!TYPES.has(file.type)) return NextResponse.json({ error: "Please choose a JPG, PNG, WebP or GIF picture." }, { status: 415 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That picture is too large (max 4 MB)." }, { status: 413 });

  const data = new Uint8Array(await file.arrayBuffer());
  // Trust the bytes, not just the label: check the file signature.
  const sig = Array.from(data.slice(0, 12));
  const isJpeg = sig[0] === 0xff && sig[1] === 0xd8;
  const isPng = sig[0] === 0x89 && sig[1] === 0x50 && sig[2] === 0x4e && sig[3] === 0x47;
  const isGif = sig[0] === 0x47 && sig[1] === 0x49 && sig[2] === 0x46;
  const isWebp = sig[0] === 0x52 && sig[1] === 0x49 && sig[2] === 0x46 && sig[3] === 0x46 && sig[8] === 0x57 && sig[9] === 0x45;
  if (!(isJpeg || isPng || isGif || isWebp)) return NextResponse.json({ error: "That file doesn't look like a picture." }, { status: 415 });
  const contentType = isJpeg ? "image/jpeg" : isPng ? "image/png" : isGif ? "image/gif" : "image/webp";

  const num = (v: FormDataEntryValue | null | undefined) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 && n < 20000 ? Math.round(n) : null;
  };
  const media = await db.mediaFile.create({
    data: {
      filename: file.name ? file.name.slice(0, 200) : null,
      contentType,
      size: data.byteLength,
      width: num(form?.get("width")),
      height: num(form?.get("height")),
      data,
      uploadedBy: staff.userId,
    },
    select: { id: true },
  });
  return NextResponse.json({ url: `/media/${media.id}` });
}
