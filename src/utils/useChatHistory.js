// The account's chat history: the list for the sidebar, and saving the open conversation
// turn by turn. Nothing is written to the device.
import { useCallback, useEffect, useRef, useState } from 'react';
import { newFoodLogId as newId } from '../data/foodLogWrites';
import {
  deleteAllConversations, deleteConversation, fetchConversation, fetchConversations, saveConversationTurn,
} from '../services/atlasService';

const TITLE_LENGTH = 60;

/** What is kept of a screen item, or null while it waits for an answer or offers a retry. */
export function turnToKeep({ note, pending, ...turn }) {
  return pending || (note?.request && !note.consent) ? null : turn;
}

/** items: the open conversation. enabled: false for the sample account, which keeps nothing. */
export default function useChatHistory(items, enabled) {
  const [conversations, setConversations] = useState([]);
  const [listState, setListState] = useState('loading'); // loading | ready | error
  const [unsaved, setUnsaved] = useState(false);
  const [currentId, setCurrentId] = useState(newId);
  const kept = useRef(new Map()); // turn id -> the JSON the server has, or is being sent
  const waiting = useRef(new Map()); // turn id -> { conversationId, turn }
  const sending = useRef(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      setConversations(await fetchConversations());
      setListState('ready');
    } catch {
      setListState('error');
    }
  }, [enabled]);
  useEffect(() => { refresh(); }, [refresh]);

  // One at a time and in order. A failure waits for the next change to be tried again.
  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (waiting.current.size) {
        const [key, entry] = waiting.current.entries().next().value;
        await saveConversationTurn(entry.conversationId, entry.turn);
        // A newer version of the same turn may have come in meanwhile.
        if (waiting.current.get(key) === entry) waiting.current.delete(key);
        setConversations((list) => {
          const known = list.find(({ id }) => id === entry.conversationId);
          const title = known?.title ?? entry.turn.question.slice(0, TITLE_LENGTH);
          return [{ id: entry.conversationId, title, updatedAt: new Date().toISOString() },
            ...list.filter((row) => row !== known)];
        });
      }
      setUnsaved(false);
    } catch (error) {
      // The server refused this turn for good: retrying would block the ones after it.
      if (error?.status === 400) waiting.current.delete(waiting.current.keys().next().value);
      setUnsaved(true);
    } finally {
      sending.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    for (const item of items) {
      const turn = turnToKeep(item);
      const json = turn && JSON.stringify(turn);
      if (!turn || kept.current.get(item.id) === json) continue;
      kept.current.set(item.id, json);
      waiting.current.set(item.id, { conversationId: currentId, turn });
    }
    if (waiting.current.size) flush();
  }, [items, enabled, currentId, flush]);

  const startNew = () => setCurrentId(newId());

  /** Makes `id` the open conversation and gives its items. */
  const open = async (id) => {
    const { turns } = await fetchConversation(id);
    const loaded = turns.map((turn) => ({ cards: [], ...turn }));
    loaded.forEach((item) => kept.current.set(item.id, JSON.stringify(turnToKeep(item))));
    setCurrentId(id);
    return loaded;
  };

  const forget = (belongs) => {
    for (const [key, entry] of waiting.current) if (belongs(entry.conversationId)) waiting.current.delete(key);
    setConversations((list) => list.filter(({ id }) => !belongs(id)));
  };
  const remove = async (id) => {
    await deleteConversation(id).catch((error) => { if (error.status !== 404) throw error; });
    forget((other) => other === id);
  };
  const removeAll = async () => {
    await deleteAllConversations();
    forget(() => true);
  };

  return { conversations, listState, unsaved, currentId, refresh, startNew, open, remove, removeAll };
}
