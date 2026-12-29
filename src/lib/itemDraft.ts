import type { EventItem } from "./database.types";

/**
 * Local copy of one event item while someone is editing it.
 *
 * Fields used to be bound straight to the server's value and saved on every
 * keystroke. Two things went wrong: letters typed faster than the round trip
 * were dropped, and editing two `meta` fields in quick succession (quantity,
 * then unit) sent the second save with the first field's old value.
 *
 * A draft shows an edit at once, groups fast edits into one save, always sends
 * `meta` with every edit made so far, and ignores refreshes that are older
 * than what was just saved.
 */

export type ItemPatch = Partial<Omit<EventItem, "meta">> & { meta?: Record<string, unknown> };
/** Resolves to an error message, or null when the save worked. */
export type SaveItem = (patch: ItemPatch) => Promise<string | null>;

interface Edit {
  value: unknown;
  sent: boolean;
  savedAt: number | null;
}

/** How long a refresh that disagrees with a finished save is treated as stale. */
const STALE_REFRESH_MS = 2_000;
const META = "meta.";

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function createItemDraft(initial: EventItem, save: SaveItem, delayMs = 400) {
  let remote = initial;
  let snapshot = initial;
  const edits = new Map<string, Edit>();
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const remoteValue = (key: string) =>
    key.startsWith(META)
      ? (remote.meta ?? {})[key.slice(META.length)]
      : (remote as Record<string, unknown>)[key];

  const mergedMeta = () => {
    const meta: Record<string, unknown> = { ...(remote.meta ?? {}) };
    for (const [key, edit] of edits) {
      if (key.startsWith(META)) meta[key.slice(META.length)] = edit.value;
    }
    return meta;
  };

  const publish = () => {
    const next: Record<string, unknown> = { ...remote };
    for (const [key, edit] of edits) {
      if (!key.startsWith(META)) next[key] = edit.value;
    }
    next.meta = mergedMeta();
    snapshot = next as EventItem;
    for (const listener of listeners) listener();
  };

  const stage = (patch: ItemPatch) => {
    const { meta, ...fields } = patch;
    for (const [key, value] of Object.entries(fields)) {
      edits.set(key, { value, sent: false, savedAt: null });
    }
    for (const [key, value] of Object.entries(meta ?? {})) {
      edits.set(META + key, { value, sent: false, savedAt: null });
    }
    publish();
  };

  const flush = (): Promise<boolean> => {
    if (timer) clearTimeout(timer);
    timer = null;
    const batch = [...edits].filter(([, edit]) => !edit.sent);
    if (batch.length === 0) return Promise.resolve(true);

    const patch: ItemPatch = {};
    for (const [key, edit] of batch) {
      edit.sent = true;
      if (key.startsWith(META)) patch.meta = mergedMeta();
      else (patch as Record<string, unknown>)[key] = edit.value;
    }

    // One save at a time, so an older one can never land last.
    const result = queue.then(async () => {
      const error = await save(patch);
      for (const [key, edit] of batch) {
        if (edits.get(key) !== edit) continue; // edited again since
        if (error || same(remoteValue(key), edit.value)) edits.delete(key);
        else edit.savedAt = Date.now();
      }
      if (error) publish();
      return !error;
    });
    queue = result.catch(() => undefined);
    return result;
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Take a fresh copy from the server without losing edits still on their way there. */
    setRemote(next: EventItem) {
      if (next === remote) return;
      remote = next;
      for (const [key, edit] of edits) {
        if (edit.savedAt === null) continue;
        if (same(remoteValue(key), edit.value) || Date.now() - edit.savedAt > STALE_REFRESH_MS) {
          edits.delete(key);
        }
      }
      publish();
    },
    /** For typing: shows at once, saves after a short pause. `meta` is merged key by key. */
    update(patch: ItemPatch) {
      stage(patch);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void flush(), delayMs);
    },
    /** For clicks: shows and saves at once. Resolves to whether the save worked. */
    updateNow(patch: ItemPatch) {
      stage(patch);
      return flush();
    },
    flush,
  };
}
