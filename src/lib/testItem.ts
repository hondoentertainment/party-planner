import type { EventItem, EventRow } from "./database.types";

/** Row builders for unit tests. */
export const testItem = (patch: Partial<EventItem> = {}): EventItem => ({
  id: "item-1",
  event_id: "event-1",
  kind: "beverage",
  phase: null,
  title: "Lemonade",
  description: null,
  status: "todo",
  assignee_id: null,
  due_at: null,
  position: 0,
  meta: {},
  created_at: "2030-01-01T00:00:00Z",
  updated_at: "2030-01-01T00:00:00Z",
  created_by: null,
  ...patch,
});

export const testEvent = (patch: Partial<EventRow> = {}) =>
  ({
    id: "event-1",
    owner_id: "owner-1",
    name: "Summer party",
    description: null,
    location: null,
    partiful_url: null,
    starts_at: "2030-07-04T22:00:00Z",
    ends_at: null,
    budget_cents: 0,
    archived: false,
    created_at: "2030-01-01T00:00:00Z",
    updated_at: "2030-01-01T00:00:00Z",
    ...patch,
  }) as EventRow;
