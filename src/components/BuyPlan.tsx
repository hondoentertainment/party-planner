import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Calculator, ChevronDown } from "lucide-react";
import {
  buildBuyPlan,
  expectedPeople,
  partyHours,
  planItemMeta,
  planMeta,
  savedSettings,
  uncoveredDiets,
  type Drinking,
  type FoodStyle,
  type PlanLine,
  type PlanSettings,
} from "../lib/buyPlan";
import type { EventItem, EventRow } from "../lib/database.types";
import { logActivity } from "../lib/activity";
import { useAuth } from "../lib/auth";
import { useEventItems, useGuestMetaCounts, usePastParties } from "../lib/hooks";
import { supabase } from "../lib/supabase";
import { useToast } from "../lib/toast";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How much to buy for the people who will really come, kept up with RSVPs. */
export function BuyPlan({
  event,
  shopping,
  canEdit,
  onSaved,
}: {
  event: EventRow;
  shopping: EventItem[];
  canEdit: boolean;
  onSaved: () => void;
}) {
  const id = useId();
  const { user } = useAuth();
  const toast = useToast();
  const { stats } = useGuestMetaCounts(event.id);
  const { items: guests } = useEventItems(event.id, "guest");
  const { items: food } = useEventItems(event.id, "food");
  const past = usePastParties(event);

  const [edited, setEdited] = useState<Partial<PlanSettings>>({});
  const [typedPeople, setTypedPeople] = useState<string | null>(null);
  const [opened, setOpened] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  const saved = useMemo(() => savedSettings(shopping), [shopping]);
  const settings: PlanSettings = {
    hours: partyHours(event),
    food: "meal",
    drinking: "some",
    ...saved,
    ...edited,
  };
  const expected = expectedPeople(stats, past);
  const people = typedPeople === null ? expected.people : Math.max(0, Math.floor(Number(typedPeople) || 0));
  const lines = buildBuyPlan(people, settings, shopping, past);
  const diets = settings.food === "none" ? [] : uncoveredDiets(guests, food);

  const toAdd = lines.filter((l) => l.state === "add");
  const toUpdate = lines.filter((l) => l.state === "update");
  const short = lines.filter((l) => l.state === "short");
  const inUse = saved !== null;
  const open = opened ?? !inUse;

  const save = async (what: PlanLine[]) => {
    if (!user || saving) return;
    setSaving(true);
    const adding = what.filter((l) => !l.item);
    const results = await Promise.all([
      ...(adding.length > 0
        ? [
            supabase.from("event_items").insert(
              adding.map((l) => ({
                event_id: event.id,
                kind: "shopping" as const,
                title: l.title,
                created_by: user.id,
                meta: planItemMeta(l, settings),
              }))
            ),
          ]
        : []),
      ...what.flatMap((l) =>
        l.item
          ? [supabase.from("event_items").update({ meta: planItemMeta(l, settings) }).eq("id", l.item.id)]
          : []
      ),
      // Every planned item carries the same choices, whichever ones changed.
      ...staleSettings(shopping, settings, what).map((item) =>
        supabase
          .from("event_items")
          .update({ meta: { ...item.meta, plan: { ...planMeta(item), ...settings } } })
          .eq("id", item.id)
      ),
    ]);
    setSaving(false);
    onSaved();
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      toast.error(`Couldn't save the plan: ${failed.error.message}`);
      return;
    }
    setOpened(false);
    void logActivity(event.id, user.id, `updated the buying plan for ${count(people, "person", "people")}`);
  };

  const summary =
    people === 0
      ? "Add guests, or type a number, to see amounts."
      : toUpdate.length + short.length > 0 && inUse
        ? `Plans changed: ${count(toUpdate.length + short.length, "amount")} no longer fit ${count(people, "person", "people")}.`
        : `For ${count(people, "person", "people")} over ${count(settings.hours, "hour")}.`;

  return (
    <section className="card p-4" aria-labelledby={`${id}-title`}>
      <button
        type="button"
        className="w-full flex items-center gap-3 text-left min-h-[44px]"
        aria-expanded={open}
        onClick={() => setOpened(!open)}
      >
        <Calculator size={20} className="text-brand-600 shrink-0" aria-hidden />
        <span className="flex-1">
          <span id={`${id}-title`} className="block font-display font-bold">How much to buy</span>
          <span className="block text-sm text-slate-500">{summary}</span>
        </span>
        <ChevronDown size={18} className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="label" htmlFor={`${id}-people`}>People to plan for</label>
              <input
                id={`${id}-people`}
                type="number"
                min={0}
                max={1000}
                className="input"
                value={typedPeople ?? expected.people}
                onChange={(e) => setTypedPeople(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-hours`}>Hours</label>
              <input
                id={`${id}-hours`}
                type="number"
                min={1}
                max={12}
                className="input"
                value={settings.hours}
                onChange={(e) =>
                  setEdited({ ...edited, hours: Math.min(12, Math.max(1, Math.round(Number(e.target.value) || 1))) })
                }
              />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-food`}>Food</label>
              <select
                id={`${id}-food`}
                className="input"
                value={settings.food}
                onChange={(e) => setEdited({ ...edited, food: e.target.value as FoodStyle })}
              >
                <option value="meal">A full meal</option>
                <option value="snacks">Snacks only</option>
                <option value="none">No food</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor={`${id}-drinking`}>Drinking alcohol</label>
              <select
                id={`${id}-drinking`}
                className="input"
                value={settings.drinking}
                onChange={(e) => setEdited({ ...edited, drinking: e.target.value as Drinking })}
              >
                <option value="most">Most people</option>
                <option value="some">About half</option>
                <option value="none">Nobody</option>
              </select>
            </div>
          </div>
          <p className="text-sm text-slate-500">
            {typedPeople === null ? (
              expected.why
            ) : (
              <button type="button" className="text-brand-700 underline" onClick={() => setTypedPeople(null)}>
                Use the guest list instead ({expected.people})
              </button>
            )}
          </p>

          {lines.length > 0 && (
            <ul className="divide-y divide-slate-100">
              {lines.map((line) => (
                <li key={line.key} className="py-2 flex items-baseline justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{line.title}</span>
                    <span className="block text-xs text-slate-500">{line.lesson ?? `Usually ${line.why}.`}</span>
                    {line.state === "update" && (
                      <span className="block text-xs text-amber-700">Your list says {amountOn(line)}.</span>
                    )}
                    {line.state === "short" && (
                      <span className="block text-xs text-amber-700">You bought {amountOn(line)}.</span>
                    )}
                  </span>
                  <span className="text-sm font-semibold whitespace-nowrap">{line.qty} {line.unit}</span>
                </li>
              ))}
            </ul>
          )}

          {diets.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 p-3 text-sm">
              <p className="font-medium">The menu is short for some guests</p>
              <ul className="mt-1">
                {diets.map((d) => (
                  <li key={d.tag}>
                    {d.label}: {count(d.guests, "guest")}, {count(d.servings, "serving")} tagged {d.tag}.
                  </li>
                ))}
              </ul>
              <Link to="../food" className="underline font-medium">Open the menu</Link>
            </div>
          )}
        </div>
      )}

      {canEdit && (toAdd.length > 0 || toUpdate.length > 0) && (open || toUpdate.length > 0) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {toUpdate.length > 0 && (
            <button type="button" className="btn-primary" disabled={saving} onClick={() => void save(toUpdate)}>
              Update {count(toUpdate.length, "amount")}
            </button>
          )}
          {open && toAdd.length > 0 && (
            <button
              type="button"
              className={toUpdate.length > 0 ? "btn-secondary" : "btn-primary"}
              disabled={saving}
              onClick={() => void save(toAdd)}
            >
              Add {count(toAdd.length, "item")} to the list
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function staleSettings(shopping: EventItem[], settings: PlanSettings, saving: PlanLine[]) {
  return shopping.filter((item) => {
    const plan = planMeta(item);
    return (
      plan &&
      !saving.some((l) => l.item?.id === item.id) &&
      (plan.hours !== settings.hours || plan.food !== settings.food || plan.drinking !== settings.drinking)
    );
  });
}

function amountOn(line: PlanLine) {
  const { qty, unit } = (line.item?.meta ?? {}) as { qty?: number; unit?: string };
  return `${qty ?? 0} ${unit ?? ""}`.trim();
}
