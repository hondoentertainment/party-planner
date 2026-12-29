import { describe, expect, it } from "vitest";
import { aggregateGuestStatsFromMetaRows, buildGuestsCsv } from "./guestStats";
import { testItem } from "./testItem";

const guest = (title: string, meta = {}) => testItem({ kind: "guest", title, meta });

describe("guest list", () => {
  it("counts plus-ones only for guests who said yes", () => {
    const stats = aggregateGuestStatsFromMetaRows([
      { meta: { rsvp: "yes", plus_one: true, plus_one_count: 2 } },
      { meta: { rsvp: "maybe", plus_one: true, plus_one_count: 4 } },
      { meta: {} },
    ]);
    expect(stats).toMatchObject({ total: 3, totalAttendees: 3, byRsvp: { yes: 1, maybe: 1, pending: 1 } });
  });

  it("escapes quotes and keeps a guest's text from running as a formula", () => {
    const [, first, second] = buildGuestsCsv([
      guest('Ann "Annie" Lee', { rsvp: "yes" }),
      guest('=HYPERLINK("http://example.com")', { email: "@example" }),
    ]).split("\r\n");
    expect(first).toMatch(/^"Ann ""Annie"" Lee","","yes"/);
    expect(second).toMatch(/^"'=HYPERLINK\(""http:\/\/example.com""\)","'@example"/);
  });
});
