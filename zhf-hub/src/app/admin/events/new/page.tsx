import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { EventForm } from "@/components/events/event-form";
import { createEvent } from "../actions";

export const metadata = { title: "New event" };

export default async function NewEventPage({ searchParams }: { searchParams: Promise<{ kind?: string; err?: string }> }) {
  await requireStaff(undefined, { events: true });
  const sp = await searchParams;
  const team = sp.kind === "team";
  const campaigns = await db.campaign.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }], select: { id: true, name: true, active: true } });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={team ? "New team event" : "New event"}
        description={
          team
            ? "A booth, fair, meeting or anything else for the staff calendar — never shown on the website."
            : "Start with the basics — you'll add tickets, questions and discount codes next."
        }
        breadcrumbs={[{ label: "Events", href: "/admin/events" }, { label: team ? "New team event" : "New" }]}
      />
      {sp.err ? <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{sp.err}</div> : null}
      <EventForm campaigns={campaigns} action={createEvent} submitLabel={team ? "Add to calendar" : "Create event"} team={team} />
    </div>
  );
}
