"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { switchViewAsPerson } from "@/app/admin/platform-operators/actions";
import { Select } from "@/components/ui/Input";
import { personnelDisplayName } from "@/lib/personnel-types";

export type PersonSwitcherOption = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  email: string | null;
};

export function PersonSwitcher({
  people,
  viewAsProfileId,
  className,
}: {
  people: PersonSwitcherOption[];
  viewAsProfileId: string | null;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const selectedId = viewAsProfileId ?? "";

  return (
    <Select
      aria-label="View as person"
      className={className}
      value={selectedId}
      disabled={pending}
      onChange={(event) => {
        const next = event.target.value || null;
        if (next === selectedId || (!next && !selectedId)) return;
        startTransition(async () => {
          try {
            await switchViewAsPerson(next);
            router.refresh();
          } catch (error) {
            window.alert(error instanceof Error ? error.message : "Could not change view-as person.");
          }
        });
      }}
    >
      <option value="">Not viewing as anyone</option>
      {people.map((person) => (
        <option key={person.id} value={person.id}>
          {personnelDisplayName(person)}
        </option>
      ))}
    </Select>
  );
}
