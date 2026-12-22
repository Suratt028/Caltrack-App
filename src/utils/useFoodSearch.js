import { useCallback, useEffect, useState } from 'react';
import { searchNutritionFoods } from '../services/foodService';
import { isOfflineError } from '../services/atlasService';

const DEBOUNCE_MS = 200;

/**
 * Debounced food search used by the Log and Scan screens. Answers to an older
 * query are dropped.
 * @returns {{ results: object[], searching: boolean, error: string, offline: { timedOut: boolean }|null, retry: () => void }}
 */
export default function useFoodSearch(query, limit = 20) {
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  // Set when the server couldn't be reached, so screens show an offline state.
  const [offline, setOffline] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const text = query.trim();

  useEffect(() => {
    setError('');
    setOffline(null);
    if (!text) {
      setResults([]);
      setSearching(false);
      return undefined;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const foods = await searchNutritionFoods(text, limit);
        if (!cancelled) setResults(foods);
      } catch (searchError) {
        if (cancelled) return;
        setResults([]);
        if (isOfflineError(searchError)) setOffline({ timedOut: Boolean(searchError.timedOut) });
        setError(searchError?.message || 'ค้นหาอาหารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text, limit, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { results, searching, error, offline, retry };
}
