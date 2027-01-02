import type { EventItem, EventRow } from "./database.types";
import { plusOnesFromMeta, type GuestMeta } from "./guestStats";

/**
 * Hands an event to Party Commander, the app for running the night. The event
 * travels in the link after the "#", which browsers don't send to any server.
 *
 * Party Commander reads it in `src/services/plannerLink.ts`. Change both together.
 */
const APP = (import.meta.env.VITE_RUN_NIGHT_URL as string | undefined) || "https://party-commander.vercel.app";

/** Names of people tasks can be assigned to, by user id. */
type Names = ReadonlyMap<string, string>;

export function runNightData(event: EventRow, items: EventItem[], names: Names, origin: string) {
  const inOrder = [...items].sort((a, b) => a.position - b.position);
  const guests = inOrder.filter((i) => i.kind === "guest" && (i.meta as GuestMeta)?.rsvp === "yes");
  const open = inOrder.filter((i) => i.status !== "done");
  const dayOf = open.filter((i) => i.kind === "setup" || (i.kind === "task" && i.phase === "day_of"));
  const playlist = inOrder.find((i) => i.kind === "music" && i.meta?.is_playlist && i.meta.url);
  return {
    v: 1,
    url: `${origin}/events/${event.id}`,
    name: event.name,
    startsAt: event.starts_at ?? "",
    place: event.location ?? "",
    playlist: (playlist?.meta.url as string | undefined) ?? "",
    guests: guests.map((g) => [g.title, plusOnesFromMeta(g.meta as GuestMeta)]),
    tasks: dayOf.map((t) => [t.title, names.get(t.assignee_id ?? "") ?? ""]),
    afterwards: open.filter((i) => i.kind === "task" && i.phase === "post").map((t) => t.title),
  };
}

export async function runNightLink(data: ReturnType<typeof runNightData>): Promise<string> {
  const stream = new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const code = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${APP}/import#${code}`;
}
