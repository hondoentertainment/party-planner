/**
 * Works out how much to buy for a party: how many people will really come,
 * the usual amount per person, and what ran out or was left over last time.
 * Plain functions, no database calls.
 */
import type { EventItem, EventRow } from "./database.types";
import { dietaryTags, type GuestListStats, type GuestMeta } from "./guestStats";

export type FoodStyle = "meal" | "snacks" | "none";
export type Drinking = "most" | "some" | "none";

export interface PlanSettings {
  hours: number;
  food: FoodStyle;
  drinking: Drinking;
}

export type PlanResult = "ran_out" | "right" | "left_over";

/** Saved on each shopping item that the plan added, in `meta.plan`. */
export interface PlanMeta extends PlanSettings {
  key: string;
  /** What the plan asked for, so a hand-edited quantity is left alone. */
  suggested: number;
  result?: PlanResult;
}

interface Rule {
  key: string;
  title: string;
  unit: string;
  store: string;
  /** How much one unit holds, in the measure that `need` returns. */
  pack: number;
  why: (s: PlanSettings) => string;
  /** Amount for this many people, before rounding up to whole packs. */
  need: (people: number, s: PlanSettings) => number;
}

const DRINKERS: Record<Drinking, number> = { most: 0.8, some: 0.5, none: 0 };

/** Two drinks in the first hour, then one an hour. */
const alcoholicDrinks = (people: number, s: PlanSettings) =>
  people * DRINKERS[s.drinking] * (s.hours + 1);

const onlyWith = (style: FoodStyle, amount: number) => (people: number, s: PlanSettings) =>
  s.food === style ? people * amount : 0;

const RULES: Rule[] = [
  {
    key: "main", title: "Main dish", unit: "lb", store: "Costco", pack: 1,
    why: () => "6 oz a person, cooked", need: onlyWith("meal", 0.375),
  },
  {
    key: "sides", title: "Side dishes", unit: "lb", store: "Costco", pack: 1,
    why: () => "8 oz a person across all sides", need: onlyWith("meal", 0.5),
  },
  {
    key: "bites", title: "Appetizers and snacks", unit: "pieces", store: "Costco", pack: 1,
    why: (s) => (s.food === "meal" ? "3 pieces a person before the meal" : "4 pieces a person an hour, up to 12"),
    need: (people, s) =>
      s.food === "meal" ? people * 3 : s.food === "snacks" ? people * Math.min(12, 4 * s.hours) : 0,
  },
  {
    key: "dessert", title: "Dessert", unit: "servings", store: "Costco", pack: 1,
    why: () => "1 serving a person", need: (people, s) => (s.food === "none" ? 0 : people),
  },
  {
    key: "beer", title: "Beer", unit: "packs (12)", store: "Liquor store", pack: 12,
    why: () => "half of the alcoholic drinks", need: (people, s) => alcoholicDrinks(people, s) * 0.5,
  },
  {
    key: "wine", title: "Wine", unit: "bottles", store: "Liquor store", pack: 5,
    why: () => "nearly a third of the alcoholic drinks, 5 glasses a bottle",
    need: (people, s) => alcoholicDrinks(people, s) * 0.3,
  },
  {
    key: "spirits", title: "Spirits", unit: "bottles (750 ml)", store: "Liquor store", pack: 16,
    why: () => "a fifth of the alcoholic drinks, 16 pours a bottle",
    need: (people, s) => alcoholicDrinks(people, s) * 0.2,
  },
  {
    key: "soft", title: "Soft drinks and water", unit: "packs (12)", store: "Costco", pack: 12,
    why: () => "2 in the first hour then 1 an hour a person, half that for drinkers",
    need: (people, s) =>
      people * (s.hours + 1) * (1 - DRINKERS[s.drinking] + DRINKERS[s.drinking] * 0.5),
  },
  {
    key: "ice", title: "Ice", unit: "bags (10 lb)", store: "Local market", pack: 10,
    why: () => "1.5 lb a person", need: (people) => people * 1.5,
  },
  {
    key: "cups", title: "Cups", unit: "packs (50)", store: "Costco", pack: 50,
    why: () => "3 a person", need: (people) => people * 3,
  },
  {
    key: "plates", title: "Plates", unit: "packs (50)", store: "Costco", pack: 50,
    why: () => "2 a person", need: (people, s) => (s.food === "none" ? 0 : people * 2),
  },
  {
    key: "napkins", title: "Napkins", unit: "packs (100)", store: "Costco", pack: 100,
    why: () => "4 a person", need: (people) => people * 4,
  },
];

const RULE_BY_KEY = new Map(RULES.map((r) => [r.key, r]));
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** Whole packs. Tiny overshoots from floating point don't buy an extra one. */
const wholePacks = (n: number) => Math.ceil(n - 1e-6);

// ---------------------------------------------------------------------------
// Past parties
// ---------------------------------------------------------------------------

export interface PastParty {
  name: string;
  /** People who said yes, plus-ones included. */
  saidYes: number;
  /** People who came, from the wrap-up. */
  came: number;
  shopping: EventItem[];
}

export function planMeta(item: EventItem): PlanMeta | null {
  const plan = (item.meta as { plan?: Partial<PlanMeta> } | null)?.plan;
  return plan && typeof plan.key === "string" && RULE_BY_KEY.has(plan.key) ? (plan as PlanMeta) : null;
}

const quantity = (item: EventItem) => Number((item.meta as { qty?: unknown }).qty) || 0;

// ---------------------------------------------------------------------------
// How many people
// ---------------------------------------------------------------------------

export interface Expected {
  people: number;
  why: string;
}

/** Past parties know best: if 8 of every 10 who said yes came, plan for that. */
export function expectedPeople(stats: GuestListStats, past: PastParty[]): Expected {
  const yes = stats.totalAttendees;
  const maybe = stats.byRsvp.maybe;
  const known = past.filter((p) => p.saidYes > 0 && p.came > 0);
  if (known.length > 0 && yes > 0) {
    const came = known.reduce((sum, p) => sum + p.came, 0);
    const said = known.reduce((sum, p) => sum + p.saidYes, 0);
    const people = Math.max(1, Math.round(yes * clamp(came / said, 0.5, 1.5)));
    const from = known.length === 1 ? known[0].name : `your last ${known.length} parties`;
    return { people, why: `${yes} said yes. At ${from}, ${said} said yes and ${came} came.` };
  }
  return {
    people: yes + Math.ceil(maybe / 2),
    why: maybe > 0 ? `${yes} said yes, plus half of the ${maybe} who said maybe.` : `${yes} said yes.`,
  };
}

/** Length of the party from its start and end, or 4 hours when it has no end. */
export function partyHours(event: Pick<EventRow, "starts_at" | "ends_at">): number {
  const ms = Date.parse(event.ends_at ?? "") - Date.parse(event.starts_at ?? "");
  return Number.isFinite(ms) && ms > 0 ? clamp(Math.round(ms / 3_600_000), 1, 12) : 4;
}

// ---------------------------------------------------------------------------
// How much
// ---------------------------------------------------------------------------

/** Something that ran out gets a quarter more; something left over, a quarter less. */
const RESULT_FACTOR: Record<PlanResult, number> = { ran_out: 1.25, right: 1, left_over: 0.75 };

interface Lesson {
  /** Multiplies the usual amount. */
  factor: number;
  note: string;
}

/** What the most recent party that has an answer for this item teaches. */
function lessonFor(rule: Rule, past: PastParty[]): Lesson | null {
  for (const party of past) {
    if (party.came <= 0) continue;
    const item = party.shopping.find((i) => planMeta(i)?.key === rule.key);
    const plan = item && planMeta(item);
    if (!item || !plan?.result) continue;
    // A changed unit means the quantity no longer counts our packs.
    if ((item.meta as { unit?: unknown }).unit !== rule.unit) continue;
    const bought = quantity(item) * rule.pack;
    const usual = rule.need(party.came, plan);
    if (bought <= 0 || usual <= 0) continue;
    const amount = `${quantity(item)} ${rule.unit}`;
    const people = `${party.came} ${party.came === 1 ? "person" : "people"}`;
    const outcome = {
      ran_out: `${amount} ran out with ${people}`,
      right: `${amount} was about right for ${people}`,
      left_over: `${amount} left plenty over with ${people}`,
    }[plan.result];
    return {
      factor: clamp((bought / usual) * RESULT_FACTOR[plan.result], 0.4, 2.5),
      note: `${party.name}: ${outcome}.`,
    };
  }
  return null;
}

export interface PlanLine {
  key: string;
  title: string;
  unit: string;
  store: string;
  qty: number;
  why: string;
  /** Set when a past party changed the amount. */
  lesson: string | null;
  /** The shopping item this line already has, if any. */
  item: EventItem | null;
  /** `add`: not on the list. `update`: need changed. `short`: bought, but too little. */
  state: "add" | "update" | "short" | "ok";
}

export function buildBuyPlan(
  people: number,
  settings: PlanSettings,
  shopping: EventItem[],
  past: PastParty[]
): PlanLine[] {
  return RULES.flatMap((rule): PlanLine[] => {
    const usual = people > 0 ? rule.need(people, settings) : 0;
    const item = shopping.find((i) => planMeta(i)?.key === rule.key) ?? null;
    if (usual <= 0) return [];
    const lesson = lessonFor(rule, past);
    const qty = wholePacks((usual * (lesson?.factor ?? 1)) / rule.pack);
    const state = !item
      ? "add"
      : planMeta(item)!.suggested === qty || quantity(item) === qty
        ? "ok"
        : item.status !== "done"
          ? "update"
          : quantity(item) < qty
            ? "short"
            : "ok";
    return [
      {
        key: rule.key,
        title: rule.title,
        unit: rule.unit,
        store: rule.store,
        qty,
        why: rule.why(settings),
        lesson: lesson?.note ?? null,
        item,
        state,
      },
    ];
  });
}

/** Meta for a shopping item added or updated from a plan line. */
export function planItemMeta(line: PlanLine, settings: PlanSettings) {
  const plan: PlanMeta = { ...settings, key: line.key, suggested: line.qty };
  return { ...(line.item?.meta ?? { store: line.store, est_cost_cents: 0 }), qty: line.qty, unit: line.unit, plan };
}

/** The choices saved with this party's plan, so everyone sees the same one. */
export function savedSettings(shopping: EventItem[]): PlanSettings | null {
  for (const item of shopping) {
    const plan = planMeta(item);
    if (plan) return { hours: plan.hours, food: plan.food, drinking: plan.drinking };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Dietary needs
// ---------------------------------------------------------------------------

/** Guests type their own needs, so match words as well as the app's tags. */
const DIETS = [
  { label: "Vegetarian or vegan", tag: "VG", guest: /\bvg\b|\bvegan|\bvegetarian|\bveggie/i },
  { label: "Gluten-free", tag: "GF", guest: /\bgf\b|gluten|celiac|coeliac/i },
  { label: "Dairy-free", tag: "DF", guest: /\bdf\b|dairy|lactose/i },
  { label: "Nut-free", tag: "Nut-free", guest: /\bnuts?\b|peanut/i },
];

export interface DietNeed {
  label: string;
  tag: string;
  guests: number;
  servings: number;
}

/** Needs on the guest list that the tagged menu doesn't cover yet. */
export function uncoveredDiets(guests: EventItem[], food: EventItem[]): DietNeed[] {
  return DIETS.flatMap(({ label, tag, guest }) => {
    const count = guests.filter((g) => {
      const meta = (g.meta ?? {}) as GuestMeta;
      return (meta.rsvp === "yes" || meta.rsvp === "maybe") && dietaryTags(meta).some((t) => guest.test(t));
    }).length;
    const servings = food.reduce((sum, f) => {
      const meta = (f.meta ?? {}) as { dietary?: string[]; servings?: number };
      return sum + (meta.dietary?.includes(tag) ? Math.max(0, Number(meta.servings) || 0) : 0);
    }, 0);
    return count > servings ? [{ label, tag, guests: count, servings }] : [];
  });
}
