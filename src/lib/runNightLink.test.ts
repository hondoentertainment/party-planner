import { expect, it } from "vitest";
import type { EventItem, EventRow } from "./database.types";
import { runNightData, runNightLink } from "./runNightLink";

const item = (kind: string, title: string, more: Partial<EventItem> = {}) =>
  ({ id: title, kind, title, status: "todo", phase: null, position: 0, assignee_id: null, meta: {}, ...more }) as EventItem;

const event = {
  id: "e1", name: "Roof party", starts_at: "2027-06-06T02:00:00.000Z", location: "Fifth floor",
} as EventRow;

const items = [
  item("guest", "Zoë", { meta: { rsvp: "yes", plus_ones: 2 } }),
  item("guest", "Not coming", { meta: { rsvp: "no" } }),
  item("task", "Chill drinks", { phase: "day_of", position: 2, assignee_id: "u1" }),
  item("setup", "Move chairs", { position: 1 }),
  item("task", "Already done", { phase: "day_of", status: "done" }),
  item("task", "Send thanks", { phase: "post" }),
  item("music", "Main", { meta: { is_playlist: true, url: "https://open.spotify.com/playlist/1" } }),
];

it("sends only what the night needs, in a link Party Commander can read", async () => {
  const data = runNightData(event, items, new Map([["u1", "Ana"]]), "https://planner.test");
  expect(data).toEqual({
    v: 1,
    url: "https://planner.test/events/e1",
    name: "Roof party",
    startsAt: "2027-06-06T02:00:00.000Z",
    place: "Fifth floor",
    playlist: "https://open.spotify.com/playlist/1",
    guests: [["Zoë", 2]],
    tasks: [["Move chairs", ""], ["Chill drinks", "Ana"]],
    afterwards: ["Send thanks"],
  });

  const link = new URL(await runNightLink(data));
  expect(link.pathname).toBe("/import");
  const bytes = Uint8Array.from(atob(link.hash.slice(1).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  expect(await new Response(stream).json()).toEqual(data);
});
