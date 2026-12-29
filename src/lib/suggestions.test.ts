import { describe, expect, it } from "vitest";
import { computeEventHealthChecklist, computeSuggestions } from "./suggestions";
import { testEvent, testItem } from "./testItem";

const context = (patch = {}) => ({
  event: testEvent(),
  items: [1, 2, 3].map((n) => testItem({ id: `t${n}`, kind: "task" })),
  collaborators: [],
  shareLinks: [],
  wrapUpFiled: false,
  ...patch,
});
const ids = (now: string, patch = {}) => computeSuggestions(context(patch), new Date(now)).map((s) => s.id);

describe("suggestions", () => {
  it("nudges the host while the party is ahead", () => {
    expect(ids("2030-06-01T12:00:00Z")).toEqual(
      expect.arrayContaining(["no_public_link", "no_guests", "no_collabs", "unassigned_tasks"])
    );
  });

  it("only asks for a wrap-up once the party is over", () => {
    expect(ids("2030-07-08T12:00:00Z")).toEqual(["no_wrap_up"]);
    expect(ids("2030-07-08T12:00:00Z", { wrapUpFiled: true })).toEqual([]);
  });

  it("warns when more guests said yes than there are servings", () => {
    const items = [
      testItem({ kind: "guest", meta: { rsvp: "yes", plus_one: true, plus_one_count: 3 } }),
      testItem({ kind: "food", meta: { servings: 2 } }),
    ];
    expect(ids("2030-06-01T12:00:00Z", { items })).toContain("food_capacity");
  });

  it("ticks off the public link once one is live", () => {
    const shareLinks = [{ enabled: true, revoked_at: null }] as never[];
    const list = computeEventHealthChecklist(context({ shareLinks }), new Date("2030-06-01T12:00:00Z"));
    expect(list.find((i) => i.id === "public_link")?.done).toBe(true);
  });
});
