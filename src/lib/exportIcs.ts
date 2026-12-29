import type { EventItem, EventRow, PublicEventShare } from "./database.types";

type PublicShareEvent = PublicEventShare["event"];

function icsEscape(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** RFC 5545: fold lines at 75 octets with CRLF + space, never inside a character. */
function foldIcsLine(line: string) {
  const encoder = new TextEncoder();
  let out = "";
  let octets = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (octets + size > 75) {
      out += "\r\n ";
      octets = 1;
    }
    out += char;
    octets += size;
  }
  return out;
}

/** Build a single-event .ics (iCalendar) file for calendar apps. */
export function buildEventIcs(event: EventRow) {
  const now = new Date();
  const stamp = formatUtcIcsDate(now);
  const uid = `${event.id}@party-planner.local`;
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Party Planner//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  // Without a date there is nothing to put on a calendar yet.
  if (event.starts_at) {
    const start = new Date(event.starts_at);
    const end = event.ends_at
      ? new Date(event.ends_at)
      : new Date(start.getTime() + 3 * 60 * 60 * 1000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${formatUtcIcsDate(start)}`,
      `DTEND:${formatUtcIcsDate(end)}`,
      `SUMMARY:${icsEscape(event.name)}`
    );
    if (event.location) lines.push(`LOCATION:${icsEscape(event.location)}`);
    const desc = [event.description, event.partiful_url ? `Partiful: ${event.partiful_url}` : ""]
      .filter(Boolean)
      .join("\n");
    if (desc) lines.push(`DESCRIPTION:${icsEscape(desc)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

export function buildEventScheduleIcs(event: EventRow, items: EventItem[]) {
  const base = buildEventIcs(event).replace(/\r\nEND:VCALENDAR\r\n$/, "");
  const stamp = formatUtcIcsDate(new Date());
  const taskEvents = items
    .filter((item) => item.due_at)
    .map((item) => {
      // Tasks are due on a day, not at a time (stored as midnight UTC).
      const start = new Date(item.due_at!);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      const lines = [
        "BEGIN:VEVENT",
        `UID:${item.id}@party-planner.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${formatIcsAllDayDate(start)}`,
        `DTEND;VALUE=DATE:${formatIcsAllDayDate(end)}`,
        `SUMMARY:${icsEscape(`Task: ${item.title}`)}`,
        item.description ? `DESCRIPTION:${icsEscape(item.description)}` : "",
        "END:VEVENT",
      ].filter(Boolean);
      return lines.map(foldIcsLine).join("\r\n");
    });
  return [base, ...taskEvents, "END:VCALENDAR"].join("\r\n") + "\r\n";
}

function formatUtcIcsDate(d: Date) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const h = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  const s = String(d.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${day}T${h}${min}${s}Z`;
}

function formatIcsAllDayDate(d: Date) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

export function downloadEventIcs(event: EventRow) {
  downloadIcsBlob(buildEventIcs(event), event.name);
}

export function downloadEventScheduleIcs(event: EventRow, items: EventItem[]) {
  downloadIcsBlob(buildEventScheduleIcs(event, items), `${event.name} schedule`);
}

/** .ics builder for the public share payload, which omits owner-only columns. */
export function buildPublicEventIcs(event: PublicShareEvent) {
  return buildEventIcs({
    ...event,
    owner_id: "",
    rsvp_count: event.rsvp_count ?? 0,
    budget_cents: 0,
    archived: false,
    created_at: event.starts_at ?? new Date().toISOString(),
    updated_at: event.starts_at ?? new Date().toISOString(),
  } as EventRow);
}

export function downloadPublicEventIcs(event: PublicShareEvent) {
  downloadIcsBlob(buildPublicEventIcs(event), event.name);
}

function downloadIcsBlob(contents: string, name: string) {
  const blob = new Blob([contents], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/[/\\?%*:|"<>]/g, "-").slice(0, 80) || "event"}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
