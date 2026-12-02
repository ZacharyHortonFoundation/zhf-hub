import type { Event } from "@prisma/client";
import { Card, CardBody, CardHeader, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/client-ui";
import { ImageUpload } from "@/components/admin/image-upload";
import { EVENT_CATEGORIES } from "@/lib/constants";
import { toLocalInput } from "@/lib/utils";

/** Create / edit form for an event's details. Server component — posts to the given server action. */
export function EventForm({
  event,
  campaigns,
  action,
  submitLabel,
  team: teamDefault = false,
}: {
  event?: Event | null;
  campaigns: { id: string; name: string; active: boolean }[];
  action: (fd: FormData) => Promise<void>;
  submitLabel: string;
  /** New team-only event (staff calendar): the short form without registration settings. */
  team?: boolean;
}) {
  const e = event;
  const team = e ? e.visibility === "TEAM" : teamDefault;
  const visibilityField = (
    <Field label="Visibility">
      <Select name="visibility" defaultValue={e?.visibility ?? (team ? "TEAM" : "PUBLIC")}>
        <option value="PUBLIC">Public — on the website when published</option>
        <option value="TEAM">Team only — staff calendar, never on the website</option>
      </Select>
    </Field>
  );
  const statusField = (
    <Field label="Status">
      <Select name="status" defaultValue={e?.status ?? (team ? "PUBLISHED" : "DRAFT")}>
        <option value="DRAFT">{team ? "Draft — not on the calendar yet" : "Draft — hidden from the website"}</option>
        <option value="PUBLISHED">{team ? "Confirmed — on the team calendar" : "Published — live on the website"}</option>
        <option value="CANCELED">Canceled</option>
      </Select>
    </Field>
  );
  const whenWhere = (
    <Card>
      <CardHeader title="When & where" />
      <CardBody className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Checkbox
            name="allDay"
            defaultChecked={e?.allDay ?? team}
            label="All day (no set time)"
            description="Only the dates are shown. Any time can be left in the fields below."
          />
        </div>
        <Field label="Starts" required>
          <Input type="datetime-local" name="startAt" defaultValue={toLocalInput(e?.startAt)} required />
        </Field>
        <Field label="Ends" hint={team ? "For several days, pick the last day." : undefined}>
          <Input type="datetime-local" name="endAt" defaultValue={toLocalInput(e?.endAt)} />
        </Field>
        <Field label="Venue name">
          <Input name="venueName" defaultValue={e?.venueName ?? ""} placeholder="e.g. Bethany Church" />
        </Field>
        <Field label="City">
          <Input name="city" defaultValue={e?.city ?? ""} placeholder="Fresno" />
        </Field>
        <Field label="Street address" className="sm:col-span-2">
          <Input name="address" defaultValue={e?.address ?? ""} placeholder="9161 N. Maple Ave." />
        </Field>
      </CardBody>
    </Card>
  );

  if (team) {
    return (
      <form action={action} className="space-y-6">
        {e ? <input type="hidden" name="id" value={e.id} /> : null}
        <Card>
          <CardHeader title="Team event" description="For the staff calendar only (booths, fairs, meetings). Never shown on the public website." />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" required className="sm:col-span-2">
              <Input name="title" defaultValue={e?.title} required placeholder="e.g. Clovis West Wellness Fair" />
            </Field>
            <Field label="Notes" className="sm:col-span-2" hint="Setup times, who's going, what to bring…">
              <Textarea name="description" defaultValue={e?.description ?? ""} rows={4} />
            </Field>
            <Field label="Category">
              <Select name="category" defaultValue={e?.category ?? "Outreach"}>
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            {statusField}
            {visibilityField}
            <Field label="Event website" hint="Optional — the host's page.">
              <Input name="externalUrl" type="url" defaultValue={e?.externalUrl ?? ""} placeholder="https://…" />
            </Field>
          </CardBody>
        </Card>
        {whenWhere}
        <div className="flex justify-end">
          <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
        </div>
      </form>
    );
  }

  return (
    <form action={action} className="space-y-6">
      {e ? <input type="hidden" name="id" value={e.id} /> : null}

      <Card>
        <CardHeader title="Basics" description="What people see on the events page." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" required className="sm:col-span-2">
            <Input name="title" defaultValue={e?.title} required placeholder="e.g. 6th Annual Break the Stigma Golf Tournament" />
          </Field>
          <Field label="Web address" hint="Leave blank to generate from the title." className="sm:col-span-2">
            <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50 pl-3.5 text-sm text-slate-500 shadow-sm focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
              <span className="shrink-0">/events/</span>
              <input name="slug" defaultValue={e?.slug} className="h-10 w-full rounded-r-xl bg-white px-2 text-slate-900 focus:outline-none" placeholder="auto" />
            </div>
          </Field>
          <Field label="Short summary" hint="One sentence shown on event cards." className="sm:col-span-2">
            <Input name="summary" defaultValue={e?.summary ?? ""} maxLength={200} />
          </Field>
          <Field label="Description" className="sm:col-span-2" hint="Line breaks are kept. Include schedule, what to bring, parking, etc.">
            <Textarea name="description" defaultValue={e?.description ?? ""} rows={8} />
          </Field>
          <Field label="Picture" className="sm:col-span-2">
            <ImageUpload name="imageUrl" defaultValue={e?.imageUrl} hint="A flyer or photo — landscape works best." />
          </Field>
          <Field label="Event website" hint="Optional — e.g. the host's page when ZHF is a guest or vendor." className="sm:col-span-2">
            <Input name="externalUrl" type="url" defaultValue={e?.externalUrl ?? ""} placeholder="https://…" />
          </Field>
          <Field label="Category">
            <Select name="category" defaultValue={e?.category ?? "Community"}>
              {EVENT_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          {statusField}
          {visibilityField}
        </CardBody>
      </Card>

      {whenWhere}

      <Card>
        <CardHeader title="Registration" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Capacity" hint="Total attendees. Leave blank for unlimited.">
            <Input type="number" min={0} name="capacity" defaultValue={e?.capacity ?? ""} />
          </Field>
          <Field label="Registration closes" hint="Defaults to the event start time.">
            <Input type="datetime-local" name="registrationDeadline" defaultValue={toLocalInput(e?.registrationDeadline)} />
          </Field>
          <Field label="Revenue campaign" hint="Ticket sales & add-on gifts roll up to this campaign." className="sm:col-span-2">
            <Select name="campaignId" defaultValue={e?.campaignId ?? ""}>
              <option value="">— None (default campaign for gifts) —</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.active ? "" : " (inactive)"}
                </option>
              ))}
            </Select>
          </Field>
          <div className="space-y-3 sm:col-span-2">
            <Checkbox name="collectAttendeeInfo" defaultChecked={e?.collectAttendeeInfo ?? true} label="Collect each attendee's name" description="Every ticket gets a named QR code. Turn off for quick RSVPs where only the buyer is needed." />
            <Checkbox name="coverFeeEnabled" defaultChecked={e?.coverFeeEnabled ?? true} label="Offer to cover processing fees" description="Buyers can add the card fee so ZHF receives 100%." />
            <Checkbox name="allowDonation" defaultChecked={e?.allowDonation ?? true} label="Ask for an add-on donation" description="Adds an optional tax-deductible gift to checkout." />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Coordinator" description="Shown on the event page for questions." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <Input name="coordinatorName" defaultValue={e?.coordinatorName ?? ""} />
          </Field>
          <Field label="Email">
            <Input type="email" name="coordinatorEmail" defaultValue={e?.coordinatorEmail ?? ""} />
          </Field>
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
