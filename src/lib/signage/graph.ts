export type GraphCredentials = {
  tenantId: string;
  clientId: string;
  clientSecret: string;
};

export type GraphCalendarEvent = {
  id: string;
  subject: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  isAllDay?: boolean;
  isCancelled?: boolean;
  organizer?: { emailAddress?: { name?: string; address?: string } };
};

type TokenResponse = {
  access_token?: string;
  error?: string;
  error_description?: string;
};

async function getAccessToken(creds: GraphCredentials): Promise<string> {
  const body = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials",
  });

  const res = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(creds.tenantId)}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
    }
  );

  const json = (await res.json()) as TokenResponse;
  if (!res.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || `Token request failed (${res.status})`);
  }
  return json.access_token;
}

export async function testGraphConnection(creds: GraphCredentials): Promise<void> {
  const token = await getAccessToken(creds);
  const res = await fetch("https://graph.microsoft.com/v1.0/organization?$select=id,displayName", {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Graph test failed (${res.status}): ${text.slice(0, 240)}`);
  }
}

/** Fetch calendar view for a room resource mailbox (UPN/email). */
export async function fetchRoomCalendarView(
  creds: GraphCredentials,
  roomUpn: string,
  start: Date,
  end: Date
): Promise<GraphCalendarEvent[]> {
  const token = await getAccessToken(creds);
  const params = new URLSearchParams({
    startDateTime: start.toISOString(),
    endDateTime: end.toISOString(),
    $select: "id,subject,start,end,isAllDay,isCancelled,organizer",
    $orderby: "start/dateTime",
    $top: "100",
  });

  const url = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(roomUpn)}/calendarView?${params}`;
  const events: GraphCalendarEvent[] = [];
  let next: string | null = url;

  while (next) {
    const res = await fetch(next, {
      headers: {
        Authorization: `Bearer ${token}`,
        Prefer: 'outlook.timezone="UTC"',
      },
      cache: "no-store",
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Calendar sync failed for ${roomUpn} (${res.status}): ${text.slice(0, 240)}`);
    }
    const json = (await res.json()) as {
      value?: GraphCalendarEvent[];
      "@odata.nextLink"?: string;
    };
    events.push(...(json.value ?? []));
    next = json["@odata.nextLink"] ?? null;
  }

  return events;
}

/** Parse Graph dateTime (often without Z) into a Date in UTC when Prefer UTC was sent. */
export function graphDateTimeToIso(dateTime: string, isAllDay: boolean): string {
  const trimmed = dateTime.trim();
  if (isAllDay) {
    // All-day values are calendar dates; treat as UTC midnight of that date.
    const dateOnly = trimmed.slice(0, 10);
    return `${dateOnly}T00:00:00.000Z`;
  }
  if (/Z$/i.test(trimmed) || /[+-]\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(trimmed).toISOString();
  }
  return new Date(`${trimmed}Z`).toISOString();
}
