import { describe, expect, it } from "vitest";
import { buildEventIcs, buildEventScheduleIcs } from "./exportIcs";
import { testEvent, testItem } from "./testItem";

const lines = (ics: string) => ics.split("\r\n");

describe("calendar files", () => {
  it("writes a valid event with a three hour default length", () => {
    const ics = lines(buildEventIcs(testEvent({ location: "Pier 1, Seattle; deck" })));
    expect(ics).toContain("DTSTART:20300704T220000Z");
    expect(ics).toContain("DTEND:20300705T010000Z");
    expect(ics).toContain("LOCATION:Pier 1\\, Seattle\\; deck");
  });

  it("leaves out an event that has no date yet", () => {
    expect(buildEventIcs(testEvent({ starts_at: null }))).not.toContain("VEVENT");
  });

  it("adds tasks as all-day entries, with no blank lines", () => {
    const task = testItem({ kind: "task", title: "Buy ice", due_at: "2030-07-03T00:00:00Z" });
    const ics = buildEventScheduleIcs(testEvent(), [task, testItem()]);
    expect(lines(ics).slice(0, -1)).not.toContain("");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(lines(ics)).toContain("DTSTART;VALUE=DATE:20300703");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("folds long lines at 75 bytes without splitting an emoji", () => {
    const name = "🎉".repeat(60);
    const ics = buildEventIcs(testEvent({ name }));
    for (const line of lines(ics)) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics.replace(/\r\n /g, "")).toContain(`SUMMARY:${name}`);
  });
});
