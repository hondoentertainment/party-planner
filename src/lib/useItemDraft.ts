import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { EventItem } from "./database.types";
import { createItemDraft, type ItemPatch } from "./itemDraft";
import { supabase } from "./supabase";
import { useToast } from "./toast";

/** Editable copy of an event item. See `itemDraft.ts` for why rows need one. */
export function useItemDraft(remote: EventItem, canEdit: boolean) {
  const toast = useToast();
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  });

  const [draft] = useState(() =>
    createItemDraft(remote, async (patch) => {
      const { error } = await supabase.from("event_items").update(patch).eq("id", remote.id);
      if (error) toastRef.current.error(`Couldn't save: ${error.message}`);
      return error?.message ?? null;
    })
  );

  useEffect(() => draft.setRemote(remote), [draft, remote]);
  // Leaving the page within the pause still saves the last edit.
  useEffect(() => () => void draft.flush(), [draft]);

  const item = useSyncExternalStore(draft.subscribe, draft.getSnapshot);
  const update = useCallback(
    (patch: ItemPatch) => {
      if (canEdit) draft.update(patch);
    },
    [canEdit, draft]
  );
  const updateNow = useCallback(
    async (patch: ItemPatch) => (canEdit ? draft.updateNow(patch) : false),
    [canEdit, draft]
  );

  return { item, update, updateNow };
}
