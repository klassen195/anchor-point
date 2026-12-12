"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createCallout, previewCalloutRecipientCount } from "@/app/callouts/actions";
import {
  CALLOUT_URGENCIES,
  CALLOUT_URGENCY_LABELS,
  type CalloutUrgency,
} from "@/lib/callouts-types";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/Field";
import { Input, Select, Textarea } from "@/components/ui/Input";

type Option = { id: string; name: string };

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((value) => value !== id) : [...list, id];
}

function CheckboxGroup({
  label,
  hint,
  options,
  selected,
  onChange,
}: {
  label: string;
  hint: string;
  options: Option[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  if (options.length === 0) return null;
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {options.map((option) => (
          <label key={option.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={selected.includes(option.id)}
              onChange={() => onChange(toggle(selected, option.id))}
            />
            {option.name}
          </label>
        ))}
      </div>
      <FieldHint>{hint}</FieldHint>
    </fieldset>
  );
}

export function CalloutForm({
  teams,
  qualifications,
}: {
  teams: Option[];
  qualifications: Option[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [urgency, setUrgency] = useState<CalloutUrgency>("priority");
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [qualificationIds, setQualificationIds] = useState<string[]>([]);
  const [deployableOnly, setDeployableOnly] = useState(true);
  const [excludeAway, setExcludeAway] = useState(true);
  const [mutualAidNote, setMutualAidNote] = useState("");
  const [recipientCount, setRecipientCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      previewCalloutRecipientCount({ title: "", teamIds, qualificationIds, deployableOnly, excludeAway })
        .then((count) => {
          if (!cancelled) setRecipientCount(count);
        })
        .catch(() => {
          if (!cancelled) setRecipientCount(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [teamIds, qualificationIds, deployableOnly, excludeAway]);

  function submit(send: boolean) {
    setError(null);
    if (send && !window.confirm(`Page ${recipientCount ?? "the selected"} member(s) now?`)) return;
    startTransition(async () => {
      try {
        const { id } = await createCallout(
          {
            title,
            message,
            urgency,
            teamIds,
            qualificationIds,
            deployableOnly,
            excludeAway,
            mutualAidNote,
          },
          { send }
        );
        router.push(`/callouts/${id}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to create callout");
      }
    });
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit(true);
      }}
    >
      <div className="space-y-1.5">
        <FieldLabel htmlFor="callout-title">Title</FieldLabel>
        <Input
          id="callout-title"
          required
          value={title}
          disabled={pending}
          placeholder="e.g. Overdue hiker — Mineral Ridge"
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <FieldLabel htmlFor="callout-message">Message</FieldLabel>
        <Textarea
          id="callout-message"
          rows={3}
          value={message}
          disabled={pending}
          placeholder="Staging location, what to bring, who to contact"
          onChange={(e) => setMessage(e.target.value)}
        />
        <FieldHint>Keep it short — the first ~400 characters go out by text.</FieldHint>
      </div>
      <div className="space-y-1.5">
        <FieldLabel htmlFor="callout-urgency">Urgency</FieldLabel>
        <Select
          id="callout-urgency"
          value={urgency}
          disabled={pending}
          onChange={(e) => setUrgency(e.target.value as CalloutUrgency)}
        >
          {CALLOUT_URGENCIES.map((value) => (
            <option key={value} value={value}>
              {CALLOUT_URGENCY_LABELS[value]}
            </option>
          ))}
        </Select>
      </div>

      <CheckboxGroup
        label="Teams"
        hint="Leave empty to page everyone."
        options={teams}
        selected={teamIds}
        onChange={setTeamIds}
      />
      <CheckboxGroup
        label="Required qualifications"
        hint="Only members holding any selected qualification."
        options={qualifications}
        selected={qualificationIds}
        onChange={setQualificationIds}
      />

      <div className="space-y-1.5">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={deployableOnly}
            disabled={pending}
            onChange={(e) => setDeployableOnly(e.target.checked)}
          />
          Deployable members only (active or probationary)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={excludeAway}
            disabled={pending}
            onChange={(e) => setExcludeAway(e.target.checked)}
          />
          Skip members marked away
        </label>
        <FieldHint>Members flagged “do not page” are always skipped.</FieldHint>
      </div>

      <div className="space-y-1.5">
        <FieldLabel htmlFor="callout-mutual-aid">Mutual aid note (optional)</FieldLabel>
        <Input
          id="callout-mutual-aid"
          value={mutualAidNote}
          disabled={pending}
          placeholder="Requesting agency or partner team"
          onChange={(e) => setMutualAidNote(e.target.value)}
        />
      </div>

      <p className="text-sm">
        {recipientCount == null
          ? "Calculating recipients…"
          : `${recipientCount} member${recipientCount === 1 ? "" : "s"} will be paged.`}
      </p>

      {error ? <FieldError>{error}</FieldError> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending || !title.trim()}>
          {pending ? "Sending…" : "Create & page"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending || !title.trim()}
          onClick={() => submit(false)}
        >
          Save draft
        </Button>
      </div>
    </form>
  );
}
