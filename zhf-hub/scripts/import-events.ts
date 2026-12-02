/**
 * ZHF Hub — apply an event import plan (website events + Drive team-calendar events) and clean up
 * text migrated from AHA. Safe to run again: new events are keyed by legacyId ("wp:<id>",
 * "drive-event:<id>") and never duplicated; existing events are matched by legacyId (then id).
 *
 *   npx tsx scripts/import-events.ts <plan.json>            # dry run: shows what would change
 *   npx tsx scripts/import-events.ts <plan.json> --commit   # writes to DATABASE_URL
 *
 * Plan entries (built from the website / Drive data, kept out of git):
 *   { action: "update", legacyId, hubId, fields: { title?, summary?, description?, category?, imageUrl?, externalUrl?, venueName?, city?, address?, status? } }
 *   { action: "create", legacyId, fields: { title, startAt, endAt, allDay, visibility, status, … } }
 *
 * After the plan, every event / opportunity description still holding AHA rich text (HTML) is
 * converted to plain text, and event images pointing at AHA's private Dynamics server (visitors
 * get "403 Forbidden") are removed.
 */
process.env.TZ = process.env.ORG_TIMEZONE || "America/Los_Angeles";

import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { htmlToText, looksLikeHtml } from "../src/lib/text";

type Fields = Record<string, unknown>;
type Entry = { action: "update" | "create"; legacyId?: string | null; hubId?: string; source?: string; fields: Fields };

const args = process.argv.slice(2);
const planPath = args.find((a) => !a.startsWith("--"));
const commit = args.includes("--commit");
if (!planPath) {
  console.error("usage: npx tsx scripts/import-events.ts <plan.json> [--commit]");
  process.exit(1);
}
const plan = JSON.parse(readFileSync(planPath, "utf8")) as Entry[];
const db = new PrismaClient();

const UPDATABLE = ["title", "summary", "description", "category", "imageUrl", "externalUrl", "venueName", "city", "address", "status", "visibility", "allDay"];
const pick = (f: Fields) => Object.fromEntries(Object.entries(f).filter(([k, v]) => UPDATABLE.includes(k) && v !== undefined));
const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70);

async function uniqueSlug(base: string) {
  const root = slugify(base) || "event";
  for (let i = 1; ; i++) {
    const slug = i === 1 ? root : `${root}-${i}`;
    if (!(await db.event.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
}

async function main() {
  const where = commit ? "WRITING to" : "DRY RUN against";
  const target = (process.env.DATABASE_URL ?? "").replace(/:[^:@/]+@/, ":•••@");
  console.log(`ZHF Hub event import — ${where} ${target}`);
  const counts = { updated: 0, created: 0, alreadyThere: 0, notFound: 0, textCleaned: 0, oppTextCleaned: 0, privateImagesRemoved: 0 };

  for (const e of plan) {
    if (e.action === "update") {
      const ev =
        (e.legacyId ? await db.event.findUnique({ where: { legacyId: e.legacyId }, select: { id: true, title: true } }) : null) ??
        (e.hubId ? await db.event.findUnique({ where: { id: e.hubId }, select: { id: true, title: true } }) : null);
      if (!ev) {
        counts.notFound++;
        console.log(`  ! not found: ${e.legacyId ?? e.hubId} (${String(e.fields.title ?? "")})`);
        continue;
      }
      if (commit) await db.event.update({ where: { id: ev.id }, data: pick(e.fields) });
      counts.updated++;
    } else {
      const legacyId = String(e.legacyId);
      if (await db.event.findUnique({ where: { legacyId }, select: { id: true } })) {
        counts.alreadyThere++;
        continue;
      }
      const f = e.fields;
      const startAt = new Date(String(f.startAt));
      if (commit) {
        await db.event.create({
          data: {
            legacyId,
            slug: await uniqueSlug(`${f.title} ${startAt.getFullYear()}`),
            title: String(f.title),
            summary: (f.summary as string | null) ?? null,
            description: (f.description as string | null) ?? null,
            imageUrl: (f.imageUrl as string | null) ?? null,
            externalUrl: (f.externalUrl as string | null) ?? null,
            category: String(f.category ?? "Community"),
            visibility: f.visibility === "TEAM" ? "TEAM" : "PUBLIC",
            status: String(f.status ?? "PUBLISHED"),
            allDay: !!f.allDay,
            startAt,
            endAt: f.endAt ? new Date(String(f.endAt)) : null,
            venueName: (f.venueName as string | null) ?? null,
            address: (f.address as string | null) ?? null,
            city: (f.city as string | null) ?? null,
            // past / partner events: no registration
            coverFeeEnabled: false,
            allowDonation: false,
            collectAttendeeInfo: false,
          },
        });
      }
      counts.created++;
    }
  }

  // Leftover AHA rich text → plain text; AHA's private image links → none.
  const events = await db.event.findMany({ select: { id: true, description: true, imageUrl: true } });
  for (const ev of events) {
    const data: Fields = {};
    if (looksLikeHtml(ev.description)) {
      data.description = htmlToText(ev.description!) || null;
      counts.textCleaned++;
    }
    if (ev.imageUrl && /\.crm\.dynamics\.com\//i.test(ev.imageUrl)) {
      data.imageUrl = null;
      counts.privateImagesRemoved++;
    }
    if (commit && Object.keys(data).length) await db.event.update({ where: { id: ev.id }, data });
  }
  const opps = await db.opportunity.findMany({ select: { id: true, description: true } });
  for (const o of opps) {
    if (!looksLikeHtml(o.description)) continue;
    counts.oppTextCleaned++;
    if (commit) await db.opportunity.update({ where: { id: o.id }, data: { description: htmlToText(o.description!) || null } });
  }

  console.log(
    `  events updated: ${counts.updated}, new: ${counts.created}, already imported: ${counts.alreadyThere}, not found: ${counts.notFound}\n` +
      `  other event write-ups cleaned: ${counts.textCleaned}, opportunity write-ups cleaned: ${counts.oppTextCleaned}, private AHA images removed: ${counts.privateImagesRemoved}`,
  );
  if (!commit) console.log("  (dry run — nothing was written; add --commit to apply)");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
