import { describe, expect, it } from "vitest";
import {
  buildBuyPlan,
  expectedPeople,
  partyHours,
  planItemMeta,
  savedSettings,
  uncoveredDiets,
  type PastParty,
  type PlanSettings,
} from "./buyPlan";
import type { EventItem } from "./database.types";
import type { GuestListStats } from "./guestStats";

const meal: PlanSettings = { hours: 4, food: "meal", drinking: "some" };

const item = (kind: string, meta: Record<string, unknown>, more: Partial<EventItem> = {}) =>
  ({ id: "i", kind, title: "x", status: "todo", meta, ...more }) as EventItem;

const stats = (yes: number, maybe = 0): GuestListStats => ({
  byRsvp: { yes, no: 0, maybe, pending: 3 },
  totalAttendees: yes,
  total: yes + maybe + 3,
});

const past = (more: Partial<PastParty> = {}): PastParty => ({
  name: "Roof party", saidYes: 20, came: 15, shopping: [], ...more,
});

const bought = (key: string, qty: number, unit: string, result: string) =>
  item("shopping", { qty, unit, plan: { ...meal, key, suggested: qty, result } }, { status: "done" });

const line = (key: string, ...args: Parameters<typeof buildBuyPlan>) =>
  buildBuyPlan(...args).find((l) => l.key === key);

describe("expectedPeople", () => {
  it("counts half the maybes when there is no history", () => {
    expect(expectedPeople(stats(10, 5), []).people).toBe(13);
  });
  it("uses how many came last time", () => {
    const expected = expectedPeople(stats(40, 5), [past()]);
    expect(expected.people).toBe(30);
    expect(expected.why).toContain("Roof party, 20 said yes and 15 came");
  });
  it("ignores parties nobody replied to, and limits a freak result", () => {
    expect(expectedPeople(stats(10), [past({ saidYes: 0 })]).people).toBe(10);
    expect(expectedPeople(stats(10), [past({ saidYes: 2, came: 60 })]).people).toBe(15);
  });
});

describe("partyHours", () => {
  it("reads the length, and falls back to 4", () => {
    expect(partyHours({ starts_at: "2027-06-05T18:00:00Z", ends_at: "2027-06-06T00:00:00Z" })).toBe(6);
    expect(partyHours({ starts_at: "2027-06-05T18:00:00Z", ends_at: null })).toBe(4);
    expect(partyHours({ starts_at: "2027-06-05T18:00:00Z", ends_at: "2027-06-05T17:00:00Z" })).toBe(4);
  });
});

describe("buildBuyPlan", () => {
  it("rounds up to whole packs", () => {
    expect(line("ice", 20, meal, [], [])).toMatchObject({ qty: 3, unit: "bags (10 lb)", state: "add" });
    // 20 people, half drinking, 5 drinks each, half of them beer: 25 cans.
    expect(line("beer", 20, meal, [], [])?.qty).toBe(3);
  });

  it("leaves out what the party doesn't need", () => {
    const keys = buildBuyPlan(20, { hours: 4, food: "none", drinking: "none" }, [], []).map((l) => l.key);
    expect(keys).toEqual(["soft", "ice", "cups", "napkins"]);
    expect(buildBuyPlan(0, meal, [], [])).toEqual([]);
  });

  it("buys more of what ran out, for this party's size", () => {
    // 15 people used more than 3 bags, so 0.2 bags each plus a quarter.
    const lesson = past({ shopping: [bought("ice", 3, "bags (10 lb)", "ran_out")] });
    const ice = line("ice", 30, meal, [], [lesson]);
    expect(ice?.qty).toBe(8);
    expect(ice?.lesson).toBe("Roof party: 3 bags (10 lb) ran out with 15 people.");
  });

  it("buys less of what was left over, from the newest party with an answer", () => {
    const newest = past({ name: "Newest" });
    const older = past({ came: 20, shopping: [bought("main", 10, "lb", "left_over")] });
    expect(line("main", 20, meal, [], [newest, older])?.qty).toBe(8);
  });

  it("learns nothing from an item whose unit was changed", () => {
    const changed = past({ shopping: [bought("ice", 30, "lb", "ran_out")] });
    expect(line("ice", 20, meal, [], [changed])).toMatchObject({ qty: 3, lesson: null });
  });

  it("flags amounts when the guest list changes", () => {
    const ice = line("ice", 20, meal, [], [])!;
    const onList = item("shopping", planItemMeta(ice, meal));
    expect(line("ice", 20, meal, [onList], [])?.state).toBe("ok");
    expect(line("ice", 40, meal, [onList], [])?.state).toBe("update");
    const done = { ...onList, status: "done" } as EventItem;
    expect(line("ice", 40, meal, [done], [])?.state).toBe("short");
    expect(line("ice", 5, meal, [done], [])?.state).toBe("ok");
  });

  it("leaves a hand-edited amount alone while the need is the same", () => {
    const meta = { ...planItemMeta(line("ice", 20, meal, [], [])!, meal), qty: 9 };
    expect(line("ice", 20, meal, [item("shopping", meta)], [])?.state).toBe("ok");
  });

  it("keeps the store and price when it updates an item", () => {
    const onList = item("shopping", {
      ...planItemMeta(line("ice", 20, meal, [], [])!, meal), store: "Costco", est_cost_cents: 500,
    });
    const meta = planItemMeta(line("ice", 40, meal, [onList], [])!, meal);
    expect(meta).toMatchObject({ store: "Costco", est_cost_cents: 500, qty: 6 });
    expect(savedSettings([item("shopping", { qty: 1 }), onList])).toEqual(meal);
  });
});

describe("uncoveredDiets", () => {
  it("matches what guests typed against the tagged menu", () => {
    const guests = [
      item("guest", { rsvp: "yes", dietary: "vegan, no nuts please" }),
      item("guest", { rsvp: "yes", dietary: ["Vegetarian"] }),
      item("guest", { rsvp: "no", dietary: ["Gluten-free"] }),
    ];
    const food = [item("food", { dietary: ["VG"], servings: 1 }), item("food", { dietary: ["Nut-free"], servings: 8 })];
    expect(uncoveredDiets(guests, food)).toEqual([
      { label: "Vegetarian or vegan", tag: "VG", guests: 2, servings: 1 },
    ]);
  });
});
