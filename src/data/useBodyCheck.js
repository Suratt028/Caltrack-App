// Runs the weekly weight and height check on Home (rules: src/utils/bodyCheck.js).
import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useApp } from '../context/AppContext';
import { goalForBody, goalMoveReason, isBodyCheckDue } from '../utils/bodyCheck';
import { todayKey } from '../utils/calculations';
import { userDataKeys } from './userDataQueries';
import { isRemoteUser } from './userDataTransforms';
import { useProfile, useWeights } from './useUserData';

/**
 * `now` is Home's clock: a new Date each time Home is opened, the app comes back or a day starts.
 * step: 'closed' | 'form' | 'saving' | 'done' ('done' only when there is a new goal to show).
 */
export default function useBodyCheck(now) {
  const { user } = useApp();
  const queryClient = useQueryClient();
  const { profile, retryProfile } = useProfile();
  const { logWeight } = useWeights();
  const [step, setStep] = useState('closed');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  // The sample account ("local_…") has no server to ask, and admins never keep a diary.
  const due = isRemoteUser(user) && user.role !== 'admin' && isBodyCheckDue(profile, todayKey(now));

  // The cached profile may be old: ask only once the server confirms the check is due.
  // Offline or with the server down this never opens the form.
  useEffect(() => {
    if (!due) return undefined;
    let current = true;
    retryProfile({ cancelRefetch: false }).then((latest) => {
      if (!current || !latest.isSuccess || !isBodyCheckDue(latest.data, todayKey(now))) return;
      setStep((value) => (value === 'closed' ? 'form' : value));
    });
    return () => { current = false; };
  }, [due, now, retryProfile]);

  const save = useCallback(async (body) => {
    setStep('saving');
    setError('');
    try {
      // A profile fetched before this save must not land on top of it.
      await queryClient.cancelQueries({ queryKey: userDataKeys.profile(user.id) });
      const goal = goalForBody(profile, body);
      await logWeight(body.weightKg, todayKey(), { profilePatch: { heightCm: body.heightCm, goal } });
      const saved = queryClient.getQueryData(userDataKeys.profile(user.id));
      const changed = goal !== profile.goal || saved?.calorieGoal !== profile.calorieGoal
        || JSON.stringify(saved?.macroGoals) !== JSON.stringify(profile.macroGoals);
      setResult({ before: profile, after: saved, moveReason: goalMoveReason(profile, body) });
      setStep(changed ? 'done' : 'closed');
    } catch (failure) {
      setError(failure?.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      setStep('form');
    }
  }, [logWeight, profile, queryClient, user]);

  // Leaves the form after a failed save, or the result; Home asks again next time if still due.
  const close = useCallback(() => {
    setError('');
    setStep('closed');
  }, []);

  return {
    // Checked on another device while the form was open: nothing left to ask.
    step: step === 'form' && !due ? 'closed' : step,
    profile, error, result, save, close,
  };
}
