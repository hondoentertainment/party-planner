import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createItemDraft, type ItemPatch } from "./itemDraft";
import { testItem } from "./testItem";

describe("item draft", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const setup = (error: string | null = null) => {
    const saves: ItemPatch[] = [];
    const draft = createItemDraft(testItem({ meta: { qty: 1, unit: "L" } }), async (patch) => {
      saves.push(patch);
      return error;
    });
    return { draft, saves };
  };

  it("shows typing at once and saves it once, after a pause", async () => {
    const { draft, saves } = setup();
    for (const title of ["I", "Ic", "Ice"]) draft.update({ title });
    expect(draft.getSnapshot().title).toBe("Ice");
    expect(saves).toEqual([]);
    await vi.advanceTimersByTimeAsync(400);
    expect(saves).toEqual([{ title: "Ice" }]);
  });

  it("keeps the first of two quick details edits", async () => {
    const { draft, saves } = setup();
    void draft.updateNow({ meta: { qty: 3 } });
    void draft.updateNow({ meta: { unit: "gal" } });
    await vi.runAllTimersAsync();
    expect(saves.at(-1)).toEqual({ meta: { qty: 3, unit: "gal" } });
  });

  it("does not let an older refresh undo a save", async () => {
    const { draft } = setup();
    await draft.updateNow({ title: "Iced tea" });
    draft.setRemote(testItem({ title: "Lemonade" }));
    expect(draft.getSnapshot().title).toBe("Iced tea");
    draft.setRemote(testItem({ title: "Iced tea" }));
    draft.setRemote(testItem({ title: "Changed by a co-host" }));
    expect(draft.getSnapshot().title).toBe("Changed by a co-host");
  });

  it("takes a co-host's edit to one field while another is being typed", () => {
    const { draft } = setup();
    draft.update({ title: "Iced t" });
    draft.setRemote(testItem({ meta: { qty: 9, unit: "L" } }));
    expect(draft.getSnapshot()).toMatchObject({ title: "Iced t", meta: { qty: 9 } });
  });

  it("goes back to the saved value when a save fails", async () => {
    const { draft } = setup("no connection");
    expect(await draft.updateNow({ title: "Iced tea" })).toBe(false);
    expect(draft.getSnapshot().title).toBe("Lemonade");
  });

  it("saves the last edit when flushed early, as when leaving the page", async () => {
    const { draft, saves } = setup();
    draft.update({ title: "Iced tea" });
    await draft.flush();
    await vi.runAllTimersAsync();
    expect(saves).toEqual([{ title: "Iced tea" }]);
  });
});
