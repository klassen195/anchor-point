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

/**
 * Verifies credentials by requesting a token, then (when a room is given) reading that room's
 * calendar. Uses only the Calendars.Read permission; does not call /organization, which needs
 * extra directory permissions the app should not have.
 */
export async function testGraphConnection(
  creds: GraphCredentials,
  roomUpn?: string | null
): Promise<{ checkedRoom: string | null }> {
  const token = await getAccessToken(creds);
  if (!roomUpn) return { checkedRoom: null };

  const now = new Date();
  const params = new URLSearchParams({
    startDateTime: now.toISOString(),
    endDateTime: new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
    $select: "id",
    $top: "1",
  });
  const res = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(roomUpn)}/calendarView?${params}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }
  );
  if (!res.ok) {
    const text = await res.text();
    const hint =
      res.status === 403
        ? " Check that Calendars.Read has admin consent and that any application access policy includes this mailbox."
        : res.status === 404
          ? " Check the room mailbox address."
          : "";
    throw new Error(`Calendar test failed for ${roomUpn} (${res.status}).${hint} ${text.slice(0, 200)}`);
  }
  return { checkedRoom: roomUpn };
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
