// Hold the same clientId across an ambiguous network failure, but allow
// another intentional serving immediately after a confirmed write.
export function createFoodLogWriter(save, today, attempts = new Map()) {
  return (entry, requestedDay, retryKey = '') => {
    const { id, time, feedbackCapturedAt, ...food } = entry;
    const key = JSON.stringify([requestedDay ?? 'today', retryKey, food]);
    let previous = attempts.get(key);
    if (previous?.pending) return previous.pending;
    if (previous && Date.now() >= previous.expires) {
      attempts.delete(key);
      previous = undefined;
    }
    const dateKey = previous?.dateKey ?? requestedDay ?? today();
    const clientId = previous?.clientId ?? newFoodLogId();
    const pending = Promise.resolve()
      .then(() => save(entry, dateKey, clientId))
      .then(result => {
        attempts.delete(key);
        return result;
      }, error => {
        if (error?.status >= 400 && error.status < 500 && error.status !== 408) {
          attempts.delete(key);
        } else {
          attempts.set(key, { clientId, dateKey, expires: Date.now() + 15 * 60 * 1000 });
          // Bound retained failed entries for long-lived tabs.
          if (attempts.size > 100) {
            for (const [oldKey, attempt] of attempts) {
              if (!attempt.pending && oldKey !== key) {
                attempts.delete(oldKey);
                break;
              }
            }
          }
        }
        throw error;
      });
    attempts.set(key, { clientId, pending });
    return pending;
  };
}

export const newFoodLogId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;

// Survive a screen remount, but never reuse an attempt after logout.
const sessions = new WeakMap();
export function foodLogAttempts(client, userId) {
  const generation = client.cacheGeneration?.();
  const last = sessions.get(client);
  if (last && last.userId === userId && last.generation === generation) return last.attempts;
  const attempts = new Map();
  sessions.set(client, { userId, generation, attempts });
  return attempts;
}
