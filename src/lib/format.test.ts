import { describe, expect, it } from "vitest";
import { formatDueDay, parseMoneyToCents } from "./format";

describe("formatting", () => {
  // `npm test` sets a time zone west of London, where this used to show Jan 9.
  it("shows a due date as the day that was picked", () => {
    expect(new Date().getTimezoneOffset()).toBeGreaterThan(0);
    expect(formatDueDay("2030-01-10T00:00:00.000Z")).toBe("Jan 10");
    expect(formatDueDay("2030-01-10T00:00:00+00:00", "EEE, MMM d")).toBe("Thu, Jan 10");
    expect(formatDueDay(null)).toBeNull();
    expect(formatDueDay("nonsense")).toBeNull();
  });

  it("reads dollar amounts as typed", () => {
    expect(parseMoneyToCents("$1,234.50")).toBe(123450);
    expect(parseMoneyToCents("12.")).toBe(1200);
    expect(parseMoneyToCents("")).toBe(0);
  });
});
