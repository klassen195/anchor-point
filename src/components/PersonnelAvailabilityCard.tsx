"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updatePersonnelAvailability } from "@/app/personnel/actions";
import {
  CONTACT_CHANNEL_LABELS,
  CONTACT_CHANNELS,
  MEMBER_STATUS_LABELS,
  MEMBER_STATUSES,
  isDeployable,
  type ContactChannel,
  type MemberStatus,
} from "@/lib/member-status";
import { isoDateLocal } from "@/lib/dates";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { FieldError, FieldHint, FieldLabel, FieldSuccess } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";

export type PersonnelAvailability = {
  member_status: MemberStatus;
  do_not_page: boolean;
  sms_consent: boolean;
  preferred_contact_channel: ContactChannel;
  away_until: string | null;
  away_note: string;
};

export function PersonnelAvailabilityCard({
  userId,
  initial,
  canEditStatus,
}: {
  userId: string;
  initial: PersonnelAvailability;
  canEditStatus: boolean;
}) {
  const router = useRouter();
  const [memberStatus, setMemberStatus] = useState<MemberStatus>(initial.member_status);
  const [doNotPage, setDoNotPage] = useState(initial.do_not_page);
  const [smsConsent, setSmsConsent] = useState(initial.sms_consent);
  const [channel, setChannel] = useState<ContactChannel>(initial.preferred_contact_channel);
  const [awayUntil, setAwayUntil] = useState(
    initial.away_until ? isoDateLocal(new Date(initial.away_until)) : ""
  );
  const [awayNote, setAwayNote] = useState(initial.away_note);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  const deployable = isDeployable({
    member_status: memberStatus,
    do_not_page: doNotPage,
    away_until: awayUntil ? new Date(`${awayUntil}T23:59:59`).toISOString() : null,
  });

  return (
    <Card className="mb-6">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-lg">Availability &amp; paging</CardTitle>
          <Badge variant={deployable ? "default" : "secondary"}>
            {deployable ? "Deployable" : "Not deployable"}
          </Badge>
        </div>
        <CardDescription>Controls who receives callouts and how they are contacted.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            setSaved(false);
            startTransition(async () => {
              try {
                await updatePersonnelAvailability({
                  userId,
                  memberStatus: canEditStatus ? memberStatus : undefined,
                  doNotPage,
                  smsConsent,
                  preferredContactChannel: channel,
                  awayUntil: awayUntil || null,
                  awayNote,
                });
                setSaved(true);
                router.refresh();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to save availability");
              }
            });
          }}
        >
          <div className="space-y-1.5">
            <FieldLabel htmlFor="member-status">Member status</FieldLabel>
            <Select
              id="member-status"
              value={memberStatus}
              disabled={pending || !canEditStatus}
              onChange={(e) => setMemberStatus(e.target.value as MemberStatus)}
            >
              {MEMBER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {MEMBER_STATUS_LABELS[status]}
                </option>
              ))}
            </Select>
            {!canEditStatus ? <FieldHint>Set by an administrator.</FieldHint> : null}
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="contact-channel">Preferred contact</FieldLabel>
            <Select
              id="contact-channel"
              value={channel}
              disabled={pending}
              onChange={(e) => setChannel(e.target.value as ContactChannel)}
            >
              {CONTACT_CHANNELS.map((value) => (
                <option key={value} value={value}>
                  {CONTACT_CHANNEL_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="away-until">Away until</FieldLabel>
            <Input
              id="away-until"
              type="date"
              value={awayUntil}
              disabled={pending}
              onChange={(e) => setAwayUntil(e.target.value)}
            />
            <FieldHint>Leave empty when available.</FieldHint>
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="away-note">Away note</FieldLabel>
            <Input
              id="away-note"
              value={awayNote}
              disabled={pending}
              placeholder="e.g. Out of state"
              onChange={(e) => setAwayNote(e.target.value)}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={smsConsent}
                disabled={pending}
                onChange={(e) => setSmsConsent(e.target.checked)}
              />
              I agree to receive callout text messages (message and data rates may apply)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={doNotPage}
                disabled={pending}
                onChange={(e) => setDoNotPage(e.target.checked)}
              />
              Do not page (skip all callouts)
            </label>
          </div>
          {error ? <FieldError className="sm:col-span-2">{error}</FieldError> : null}
          {saved && !error ? <FieldSuccess className="sm:col-span-2">Saved.</FieldSuccess> : null}
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Saving…" : "Save availability"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
