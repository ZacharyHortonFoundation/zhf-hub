"use client";

import { useRef, useState } from "react";
import { ImagePlus, Link2, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

const MAX_SIDE = 1920; // px — plenty for event pages and cards
const UPLOAD_LIMIT = 4 * 1024 * 1024; // the server accepts up to 4 MB

/** Shrinks big photos in the browser (keeps GIFs and small PNGs as they are). */
async function prepare(file: File): Promise<{ blob: Blob; name: string; width?: number; height?: number }> {
  if (file.type === "image/gif") return { blob: file, name: file.name };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { blob: file, name: file.name };
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const keepPng = file.type === "image/png" && file.size <= 1.5 * 1024 * 1024 && scale === 1;
  if (keepPng || (scale === 1 && file.size <= 600 * 1024)) return { blob: file, name: file.name, width, height };
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { blob: file, name: file.name, width: bitmap.width, height: bitmap.height };
  ctx.fillStyle = "#ffffff"; // transparent areas → white in the JPEG
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
  if (!blob || (blob.size >= file.size && file.size <= UPLOAD_LIMIT)) return { blob: file, name: file.name, width, height };
  return { blob, name: file.name.replace(/\.[a-z0-9]+$/i, "") + ".jpg", width, height };
}

/**
 * Picture field for staff forms: click (or drag a file) to upload — stored in ZHF Hub and saved as
 * "/media/<id>" in the hidden form field — or switch to pasting a web address.
 */
export function ImageUpload({ name, defaultValue, hint }: { name: string; defaultValue?: string | null; hint?: string }) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Please choose a picture (JPG, PNG, WebP or GIF).");
      return;
    }
    setBusy(true);
    try {
      const p = await prepare(file);
      if (p.blob.size > UPLOAD_LIMIT) throw new Error("That picture is too large (max 4 MB) — try a smaller one.");
      const fd = new FormData();
      fd.append("file", p.blob, p.name);
      if (p.width) fd.append("width", String(p.width));
      if (p.height) fd.append("height", String(p.height));
      const res = await fetch("/admin/api/media", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error || "Upload failed — please try again.");
      setUrl(data.url);
      setLinkMode(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const choose = () => fileRef.current?.click();

  return (
    <div>
      <input type="hidden" name={name} value={url} />
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />

      {linkMode ? (
        <div className="flex gap-2">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            className="block h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
          />
          <button type="button" onClick={() => setLinkMode(false)} className="shrink-0 rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Done
          </button>
        </div>
      ) : url ? (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" className="h-28 w-full rounded-lg bg-white object-cover sm:w-44" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={choose} disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Replace
            </button>
            <button type="button" onClick={() => setUrl("")} disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60">
              <Trash2 className="size-4" /> Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={choose}
          disabled={busy}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void upload(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-7 text-center transition",
            over ? "border-brand-500 bg-brand-50" : "border-slate-300 bg-white hover:border-brand-400 hover:bg-slate-50",
            busy && "opacity-70",
          )}
        >
          {busy ? <Loader2 className="size-6 animate-spin text-brand-500" /> : <ImagePlus className="size-6 text-brand-500" />}
          <span className="text-sm font-medium text-slate-800">{busy ? "Uploading…" : "Click to upload a picture"}</span>
          <span className="text-xs text-slate-500">or drag it here · JPG, PNG, WebP or GIF</span>
        </button>
      )}

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{error ? <span className="text-red-600">{error}</span> : hint}</p>
        {!linkMode ? (
          <button type="button" onClick={() => setLinkMode(true)} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
            <Link2 className="size-3.5" /> Use a web address instead
          </button>
        ) : null}
      </div>
    </div>
  );
}
