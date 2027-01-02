import type { EventItem } from "../lib/database.types";
import { planMeta, type PlanResult } from "../lib/buyPlan";
import { supabase } from "../lib/supabase";
import { useToast } from "../lib/toast";

const ANSWERS: { key: PlanResult; label: string }[] = [
  { key: "ran_out", label: "Ran out" },
  { key: "right", label: "About right" },
  { key: "left_over", label: "Lots left" },
];

/** Asks how each planned item went, which sets the amounts for the next party. */
export function PlanResults({
  items,
  canEdit,
  onSaved,
}: {
  items: EventItem[];
  canEdit: boolean;
  onSaved: () => void;
}) {
  const toast = useToast();
  const planned = items.filter((i) => i.kind === "shopping" && planMeta(i));
  if (planned.length === 0) return null;

  const answer = async (item: EventItem, result: PlanResult) => {
    const meta = { ...item.meta, plan: { ...planMeta(item), result } };
    const { error } = await supabase.from("event_items").update({ meta }).eq("id", item.id);
    if (error) toast.error(`Couldn't save: ${error.message}`);
    else onSaved();
  };

  return (
    <section className="card p-4" aria-labelledby="plan-results">
      <h3 id="plan-results" className="font-display font-bold">Did you buy the right amount?</h3>
      <p className="text-sm text-slate-500 mt-0.5">
        With the actual guest count above, your answers set the amounts for your next party.
      </p>
      <ul className="mt-3 divide-y divide-slate-100">
        {planned.map((item) => {
          const { qty, unit } = item.meta as { qty?: number; unit?: string };
          const result = planMeta(item)?.result;
          return (
            <li key={item.id} className="py-2 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-sm">
                <span className="font-medium">{item.title}</span>{" "}
                <span className="text-slate-500">{qty} {unit}</span>
              </span>
              <span className="flex gap-1" role="group" aria-label={`How much ${item.title} was there?`}>
                {ANSWERS.map((a) => (
                  <button
                    key={a.key}
                    type="button"
                    aria-pressed={result === a.key}
                    disabled={!canEdit}
                    onClick={() => void answer(item, a.key)}
                    className={`min-h-[44px] px-3 rounded-lg text-xs font-medium ${
                      result === a.key ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
