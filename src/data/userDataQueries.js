// Server state for the signed-in user: profile, food logs and weigh-ins.
// Query definitions plus the write operations, as plain functions so both the
// React hooks (useUserData.js) and AppContext (login/bootstrap) can use them.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { queryOptions } from '@tanstack/react-query';
import { buildProfileGoals, todayKey, withProfileGoals } from '../utils/calculations';
import {
  deleteLog,
  fetchLogs,
  fetchProfile,
  fetchWeights,
  mapRemoteProfile,
  saveLog,
  saveProfile,
  saveWeight,
  updateLog,
} from '../services/atlasService';
import {
  applyLogPatch,
  groupLogsByDate,
  groupWeightsByDate,
  isRemoteUser,
  isServerLogId,
  toCompleteProfile,
} from './userDataTransforms';

export const userDataKeys = {
  all: (userId) => ['user', userId ?? null],
  profile: (userId) => ['user', userId ?? null, 'profile'],
  logs: (userId) => ['user', userId ?? null, 'logs'],
  weights: (userId) => ['user', userId ?? null, 'weights'],
};

// Local-only accounts (id "local_…") never fetch: their data lives only in the cache.
export const profileQuery = (user) =>
  queryOptions({
    queryKey: userDataKeys.profile(user?.id),
    queryFn: async () => toCompleteProfile(await fetchProfile(user.id)),
    // Apply current rules to restored/offline profiles as well as fresh data.
    select: toCompleteProfile,
    enabled: isRemoteUser(user),
  });

export const logsQuery = (user) =>
  queryOptions({
    queryKey: userDataKeys.logs(user?.id),
    queryFn: async () => groupLogsByDate(await fetchLogs(user.id)),
    enabled: isRemoteUser(user),
  });

export const weightsQuery = (user) =>
  queryOptions({
    queryKey: userDataKeys.weights(user?.id),
    queryFn: async () => groupWeightsByDate(await fetchWeights(user.id)),
    enabled: isRemoteUser(user),
  });

// Loads everything after sign-in. Never throws: screens show cached/empty data
// and the queries retry on their own.
export function prefetchUserData(queryClient, user) {
  if (!isRemoteUser(user)) return Promise.resolve();
  return Promise.all([
    queryClient.prefetchQuery(profileQuery(user)),
    queryClient.prefetchQuery(logsQuery(user)),
    queryClient.prefetchQuery(weightsQuery(user)),
  ]);
}

// ---- Writes ---------------------------------------------------------------
// Server first, then the cache, so the UI only shows what the server accepted
// (optimistic updates and an offline queue come with the next phase).

export async function completeOnboarding(queryClient, user, rawProfile) {
  // Weight and height were just entered: the next check is 7 days from today.
  const merged = { ...rawProfile, ...buildProfileGoals(rawProfile), bodyCheckedOn: todayKey() };
  const shared = isRemoteUser(user) ? await saveProfile(user.id, merged) : merged;
  const next = mapRemoteProfile(shared) || merged;
  queryClient.setQueryData(userDataKeys.profile(user?.id), next);
}

export async function updateProfile(queryClient, user, patch) {
  const current = queryClient.getQueryData(userDataKeys.profile(user?.id));
  const merged = {
    ...current,
    ...patch,
    // The server stores the name as `name`; without this the old one wins over a new displayName.
    ...(patch.displayName !== undefined && { name: patch.displayName }),
  };
  const hasBodyMetrics = ['age', 'heightCm', 'weightKg'].every(
    (field) => Number.isFinite(Number(merged[field])) && Number(merged[field]) > 0,
  );
  const nextProfile = hasBodyMetrics ? withProfileGoals(merged) : merged;
  const shared = isRemoteUser(user) ? await saveProfile(user.id, nextProfile) : nextProfile;
  queryClient.setQueryData(userDataKeys.profile(user?.id), mapRemoteProfile(shared) || nextProfile);
}

// Functional update on the latest cached logs, so two quick taps on "+" each
// build on the other's result.
function updateLogsCache(queryClient, user, update) {
  queryClient.setQueryData(userDataKeys.logs(user?.id), (current) => update(current || {}));
}

// Returns the saved entry, so the caller can offer to undo it. An entry added to an
// earlier day gets no time: the clock now says nothing about when it was eaten.
export async function addFoodLog(queryClient, user, entry, dateKey = todayKey(), clientId) {
  const nextEntry = {
    ...entry,
    id: clientId ?? `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    ...(dateKey === todayKey() && { time: new Date().toISOString() }),
  };
  let savedEntry = nextEntry;
  if (isRemoteUser(user)) {
    const log = await saveLog(user.id, { dateKey, entry: nextEntry, clientId: nextEntry.id });
    if (!log?._id) throw new Error('เซิร์ฟเวอร์ไม่ได้ยืนยันการบันทึกอาหาร กรุณาลองใหม่');
    savedEntry = { ...log.entry, id: String(log._id) };
  }
  updateLogsCache(queryClient, user, (current) => ({
    ...current,
    [dateKey]: (current[dateKey] || []).some(item => item.id === savedEntry.id)
      ? current[dateKey] : [...(current[dateKey] || []), savedEntry],
  }));
  return savedEntry;
}

export async function removeFoodLog(queryClient, user, entryId, dateKey = todayKey()) {
  if (isRemoteUser(user) && isServerLogId(entryId)) {
    try {
      await deleteLog(user.id, entryId);
    } catch (error) {
      // Already gone, e.g. removed on another device: still take it out of the cache.
      if (error?.status !== 404) throw error;
    }
  }
  updateLogsCache(queryClient, user, (current) => ({
    ...current,
    [dateKey]: (current[dateKey] || []).filter((e) => e.id !== entryId),
  }));
}

// patch: see updateLog in services/atlasService.js for the fields it may hold.
export async function updateFoodLog(queryClient, user, entryId, dateKey = todayKey(), patch = {}) {
  let serverEntry = null;
  if (isRemoteUser(user) && isServerLogId(entryId)) {
    const log = await updateLog(user.id, entryId, patch);
    if (!log?._id) throw new Error('เซิร์ฟเวอร์ไม่ได้ยืนยันการแก้ไขอาหาร กรุณาลองใหม่');
    serverEntry = { ...log.entry, id: String(log._id) };
  }
  updateLogsCache(queryClient, user, (current) => ({
    ...current,
    [dateKey]: (current[dateKey] || []).map((e) => {
      if (e.id !== entryId) return e;
      return serverEntry || applyLogPatch(e, patch);
    }),
  }));
}

// Today's weigh-in is also the profile's current weight, so goals stay in step.
// A weight the goals can't be worked out from (e.g. "lose" once BMI drops below 18.5)
// is still saved; the profile then has no goals until the user picks another one.
export async function logWeight(queryClient, user, weightKg, dateKey = todayKey(), { syncProfile = true, profilePatch } = {}) {
  const profileKey = userDataKeys.profile(user?.id);
  const profile = queryClient.getQueryData(profileKey);
  const sync = syncProfile && dateKey === todayKey();
  if ((sync && !profile) || (profilePatch && !sync)) {
    throw new Error('กรุณาโหลดโปรไฟล์และตรวจสอบวันที่ก่อนบันทึกน้ำหนัก');
  }
  let next;
  let patch;
  if (sync) {
    const merged = withProfileGoals({ ...profile, ...profilePatch, weightKg });
    const { displayName, ...changes } = profilePatch || {};
    patch = {
      ...changes,
      ...(displayName !== undefined && { name: displayName }),
      weightKg,
      ...(merged.macroGoals && {
        kcalGoal: merged.calorieGoal,
        proteinGoal: merged.macroGoals.protein,
        carbsGoal: merged.macroGoals.carbs,
        fatGoal: merged.macroGoals.fat,
      }),
    };
    next = { ...merged, ...patch };
  }
  if (isRemoteUser(user)) {
    const saved = await saveWeight(user.id, dateKey, weightKg, patch);
    if (sync) next = withProfileGoals({ ...next, ...saved });
  }
  if (sync) queryClient.setQueryData(profileKey, next);
  queryClient.setQueryData(userDataKeys.weights(user?.id), (current) => ({
    ...(current || {}),
    [dateKey]: weightKg,
  }));
}

// ---- One-time move from the pre-TanStack AsyncStorage cache ---------------

const LEGACY_GLOBAL_KEYS = {
  profile: '@caltrack/profile',
  logs: '@caltrack/logs',
  weights: '@caltrack/weights',
};

export function legacyUserDataKeys(userId) {
  const prefix = `@caltrack/users/${userId}`;
  return { profile: `${prefix}/profile`, logs: `${prefix}/logs`, weights: `${prefix}/weights` };
}

export const LEGACY_GLOBAL_DATA_KEYS = Object.values(LEGACY_GLOBAL_KEYS);

function parseJson(raw) {
  try {
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

// Global keys have no trustworthy owner. Only migrate this user's own records.
export async function migrateLegacyUserCache(queryClient, user) {
  if (!user?.id) return;
  const perUser = legacyUserDataKeys(user.id);
  try {
    const generation = queryClient.cacheGeneration();
    const raw = Object.fromEntries(await AsyncStorage.multiGet(Object.values(perUser)));
    if (generation !== queryClient.cacheGeneration()) return;
    const migrated = [];
    for (const [field, key] of Object.entries(perUser)) {
      const data = parseJson(raw[key]);
      if (!data || typeof data !== 'object' || Array.isArray(data)) continue;
      if (field === 'logs' && !Object.values(data).every(entries =>
        Array.isArray(entries) && entries.every(entry => entry && typeof entry === 'object' && !Array.isArray(entry))
      )) continue;
      if (field === 'weights' && !Object.values(data).every(weight => Number.isFinite(weight) && weight > 0)) continue;
      const value = field === 'profile' ? toCompleteProfile(mapRemoteProfile(data)) : data;
      if (!value) continue;
      const queryKey = userDataKeys[field](user.id);
      const existing = queryClient.getQueryData(queryKey);
      if (existing === undefined) queryClient.setQueryData(queryKey, value, { updatedAt: 0 });
      else if (JSON.stringify(existing) !== JSON.stringify(value)) continue;
      if (queryClient.getQueryState(queryKey)?.status === 'success') migrated.push(key);
    }
    if (!migrated.length) return;
    await queryClient.persistMigration();
    await AsyncStorage.multiRemove(migrated);
  } catch {
    console.warn('Legacy cache migration incomplete');
  }
}
