import { useState } from "react";
import { Copy, PartyPopper } from "lucide-react";
import type { EventItem, EventRow } from "../lib/database.types";
import { daysUntil } from "../lib/format";
import { useEventMembers } from "../lib/hooks";
import { runNightData, runNightLink } from "../lib/runNightLink";
import { useToast } from "../lib/toast";

/** In the last week, offers to open the event in the app for running the night. */
export function RunTheNight({ event, items }: { event: EventRow; items: EventItem[] }) {
  const members = useEventMembers(event.id, event.owner_id);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const days = daysUntil(event.starts_at);
  if (days == null || days < 0 || days > 7) return null;

  const withLink = async (then: (link: string) => Promise<void> | void) => {
    setBusy(true);
    try {
      const names = new Map(members.map((m) => [m.id, m.display_name ?? ""]));
      await then(await runNightLink(runNightData(event, items, names, window.location.origin)));
    } catch {
      toast.error("Couldn't make the link. Try again.");
    }
    setBusy(false);
  };

  return (
    <section className="card p-5" aria-labelledby="run-the-night">
      <h2 id="run-the-night" className="font-display font-bold text-lg flex items-center gap-2">
        <PartyPopper size={18} className="text-brand-600" aria-hidden /> Run the night
      </h2>
      <p className="text-sm text-slate-500 mt-1">
        Opens Party Commander with your door list and day-of tasks. It calls out each task when it's due and
        checks guests in, without a signal. Open it on the phone you'll carry.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-primary"
          disabled={busy}
          onClick={() => void withLink((link) => window.location.assign(link))}
        >
          Run the night
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() =>
            void withLink(async (link) => {
              await navigator.clipboard.writeText(link);
              toast.success("Link copied. It includes your guests' names, so send it only to your hosts.");
            })
          }
        >
          <Copy size={14} /> Copy link for my phone
        </button>
      </div>
    </section>
  );
}
