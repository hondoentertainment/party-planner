import { afterEach, beforeEach, expect, it, vi } from "vitest";
import handler from "../api/event.ics";

const event = { id: "e1", name: "Summer party", starts_at: null, ends_at: null, description: null, location: null };
const feed = (query = "?token=abc") => handler(new Request(`https://example.com/api/event.ics${query}`));

beforeEach(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://db.example.com");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("serves the event to calendar apps", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ event: { ...event, starts_at: "2030-07-04T22:00:00Z" } }));
  const res = await feed();
  expect(res.headers.get("content-type")).toContain("text/calendar");
  expect(await res.text()).toContain("DTSTART:20300704T220000Z");
});

it("keeps an undated event off subscribers' calendars", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ event }));
  expect(await (await feed()).text()).not.toContain("VEVENT");
});

it("refuses a missing or revoked link", async () => {
  vi.stubGlobal("fetch", async () => Response.json(null));
  expect((await feed("")).status).toBe(400);
  expect((await feed()).status).toBe(404);
});
