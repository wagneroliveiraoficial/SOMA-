import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  VALIDATION_LIMITS,
  type Challenge,
  type ChallengeFrequency,
  type ChallengeMode,
  type ChallengeStatus,
  type Deposit,
  type DepositType,
  type Goal,
  type GoalContribution,
  type PersistedAchievement,
  type PersistedHistoryRecord,
  type ThemePreference,
  type UserProfile,
} from '../types/somae';
import { clampCents } from '../utils/money';

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export function historyIdForDeposit(depositId: string): string {
  return `hist_dep_${depositId}`;
}

export function historyIdForGoalContribution(contributionId: string): string {
  return `hist_gc_${contributionId}`;
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  themePreference?: ThemePreference;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const cleanName = sanitizeString(
      params.displayName || params.email.split('@')[0] || 'Usuário',
      VALIDATION_LIMITS.MAX_DISPLAY_NAME_LEN
    );
    const cleanEmail = sanitizeString(params.email, 200);
    const themePref: ThemePreference = params.themePreference ?? 'light';

    const payload = {
      uid: params.uid,
      displayName: cleanName,
      email: cleanEmail,
      currency: 'BRL' as const,
      monthlyTargetCents: 0,
      notificationsEnabled: true,
      weekStartsOnMonday: false,
      themePreference: themePref,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
    return {
      uid: params.uid,
      displayName: cleanName,
      email: cleanEmail,
      currency: 'BRL',
      monthlyTargetCents: 0,
      notificationsEnabled: true,
      weekStartsOnMonday: false,
      themePreference: themePref,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileSettings(
  uid: string,
  updates: {
    displayName: string;
    monthlyTargetCents: number;
    notificationsEnabled: boolean;
    weekStartsOnMonday: boolean;
    themePreference?: ThemePreference;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const payload: Record<string, unknown> = {
      displayName: sanitizeString(
        updates.displayName || 'Usuário',
        VALIDATION_LIMITS.MAX_DISPLAY_NAME_LEN
      ),
      monthlyTargetCents: clampCents(updates.monthlyTargetCents),
      notificationsEnabled: Boolean(updates.notificationsEnabled),
      weekStartsOnMonday: Boolean(updates.weekStartsOnMonday),
      updatedAt: serverTimestamp(),
    };
    if (updates.themePreference) {
      payload.themePreference = updates.themePreference;
    }
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserThemePreference(
  uid: string,
  themePreference: ThemePreference
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      themePreference,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeChallenges(
  uid: string,
  onData: (challenges: Challenge[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/challenges`;
  const q = query(
    collection(db, 'users', uid, 'challenges'),
    where('userId', '==', uid),
    limit(500)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Challenge[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Challenge, 'id'>),
      }));
      items.sort((a, b) => {
        const msA = a.createdAt?.toMillis?.() ?? 0;
        const msB = b.createdAt?.toMillis?.() ?? 0;
        return msB - msA;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeDeposits(
  uid: string,
  onData: (deposits: Deposit[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/deposits`;
  const q = query(
    collection(db, 'users', uid, 'deposits'),
    where('userId', '==', uid),
    limit(1000)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Deposit[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Deposit, 'id'>),
      }));
      items.sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        if (cmp !== 0) return cmp;
        const msA = a.createdAt?.toMillis?.() ?? 0;
        const msB = b.createdAt?.toMillis?.() ?? 0;
        return msB - msA;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeGoals(
  uid: string,
  onData: (goals: Goal[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/goals`;
  const q = query(
    collection(db, 'users', uid, 'goals'),
    where('userId', '==', uid),
    limit(500)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Goal[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Goal, 'id'>),
      }));
      items.sort((a, b) => {
        const msA = a.createdAt?.toMillis?.() ?? 0;
        const msB = b.createdAt?.toMillis?.() ?? 0;
        return msB - msA;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeGoalContributions(
  uid: string,
  onData: (items: GoalContribution[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/goalContributions`;
  const q = query(
    collection(db, 'users', uid, 'goalContributions'),
    where('userId', '==', uid),
    limit(1000)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: GoalContribution[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GoalContribution, 'id'>),
      }));
      items.sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        if (cmp !== 0) return cmp;
        const msA = a.createdAt?.toMillis?.() ?? 0;
        const msB = b.createdAt?.toMillis?.() ?? 0;
        return msB - msA;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeHistory(
  uid: string,
  onData: (items: PersistedHistoryRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/history`;
  const q = query(
    collection(db, 'users', uid, 'history'),
    where('userId', '==', uid),
    limit(1000)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: PersistedHistoryRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PersistedHistoryRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        if (cmp !== 0) return cmp;
        const msA = a.createdAt?.toMillis?.() ?? 0;
        const msB = b.createdAt?.toMillis?.() ?? 0;
        return msB - msA;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeAchievements(
  uid: string,
  onData: (items: PersistedAchievement[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/achievements`;
  const q = query(
    collection(db, 'users', uid, 'achievements'),
    where('userId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: PersistedAchievement[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PersistedAchievement, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export async function saveUnlockedAchievement(
  uid: string,
  input: {
    achievementId: string;
    title: string;
    category: PersistedAchievement['category'];
  }
): Promise<void> {
  const path = `users/${uid}/achievements/${input.achievementId}`;
  const ref = doc(db, 'users', uid, 'achievements', input.achievementId);
  try {
    await setDoc(ref, {
      userId: uid,
      achievementId: input.achievementId,
      title: sanitizeString(input.title, VALIDATION_LIMITS.MAX_NAME_LEN),
      category: input.category,
      unlockedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface CreateChallengeInput {
  name: string;
  description: string;
  targetAmountCents: number;
  startDate: string;
  endDate: string;
  durationDays: number;
  frequency: ChallengeFrequency;
  mode: ChallengeMode;
  installmentCount: number;
  firstInstallmentCents: number;
  lastInstallmentCents: number;
  stepCents: number;
  customAmountsCents: number[];
  customDates?: string[];
  recalculatedFromDate?: string;
  preservedSavedCents?: number;
}

export async function createChallenge(uid: string, input: CreateChallengeInput): Promise<string> {
  const id = generateId('ch');
  const path = `users/${uid}/challenges/${id}`;
  const ref = doc(db, 'users', uid, 'challenges', id);

  const boundedCustom =
    input.mode === 'custom'
      ? input.customAmountsCents
          .slice(0, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS)
          .map((c) => Math.max(1, clampCents(c)))
      : [];

  const boundedCustomDates =
    input.mode === 'custom'
      ? (input.customDates ?? [])
          .slice(0, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS)
          .filter((d) => VALIDATION_LIMITS.DATE_PATTERN.test(d))
      : [];

  try {
    await setDoc(ref, {
      userId: uid,
      name: sanitizeString(input.name, VALIDATION_LIMITS.MAX_NAME_LEN),
      description: sanitizeString(input.description, VALIDATION_LIMITS.MAX_DESC_LEN),
      targetAmountCents: Math.max(1, clampCents(input.targetAmountCents)),
      savedAmountCents: 0,
      startDate: input.startDate,
      endDate: input.endDate,
      durationDays: Math.max(
        VALIDATION_LIMITS.MIN_DURATION_DAYS,
        Math.min(VALIDATION_LIMITS.MAX_DURATION_DAYS, Math.round(input.durationDays))
      ),
      frequency: input.frequency,
      mode: input.mode,
      status: 'active' as ChallengeStatus,
      installmentCount: Math.max(
        1,
        Math.min(VALIDATION_LIMITS.MAX_INSTALLMENTS, Math.round(input.installmentCount))
      ),
      firstInstallmentCents: clampCents(input.firstInstallmentCents),
      lastInstallmentCents: clampCents(input.lastInstallmentCents),
      stepCents: clampCents(input.stepCents),
      customAmountsCents: boundedCustom,
      customDates: boundedCustomDates,
      recalculatedFromDate: '',
      preservedSavedCents: 0,
      depositCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChallengeDetails(
  uid: string,
  challengeId: string,
  input: CreateChallengeInput
): Promise<void> {
  const path = `users/${uid}/challenges/${challengeId}`;
  const ref = doc(db, 'users', uid, 'challenges', challengeId);

  const boundedCustom =
    input.mode === 'custom'
      ? input.customAmountsCents
          .slice(0, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS)
          .map((c) => Math.max(1, clampCents(c)))
      : [];

  const boundedCustomDates =
    input.mode === 'custom'
      ? (input.customDates ?? [])
          .slice(0, VALIDATION_LIMITS.MAX_CUSTOM_AMOUNTS)
          .filter((d) => VALIDATION_LIMITS.DATE_PATTERN.test(d))
      : [];

  const safeRecalcDate =
    input.recalculatedFromDate && VALIDATION_LIMITS.DATE_PATTERN.test(input.recalculatedFromDate)
      ? input.recalculatedFromDate
      : '';

  try {
    await updateDoc(ref, {
      name: sanitizeString(input.name, VALIDATION_LIMITS.MAX_NAME_LEN),
      description: sanitizeString(input.description, VALIDATION_LIMITS.MAX_DESC_LEN),
      targetAmountCents: Math.max(1, clampCents(input.targetAmountCents)),
      startDate: input.startDate,
      endDate: input.endDate,
      durationDays: Math.max(
        VALIDATION_LIMITS.MIN_DURATION_DAYS,
        Math.min(VALIDATION_LIMITS.MAX_DURATION_DAYS, Math.round(input.durationDays))
      ),
      frequency: input.frequency,
      mode: input.mode,
      installmentCount: Math.max(
        1,
        Math.min(VALIDATION_LIMITS.MAX_INSTALLMENTS, Math.round(input.installmentCount))
      ),
      firstInstallmentCents: clampCents(input.firstInstallmentCents),
      lastInstallmentCents: clampCents(input.lastInstallmentCents),
      stepCents: clampCents(input.stepCents),
      customAmountsCents: boundedCustom,
      customDates: boundedCustomDates,
      recalculatedFromDate: safeRecalcDate,
      preservedSavedCents: clampCents(input.preservedSavedCents ?? 0),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateChallengeStatus(
  uid: string,
  challengeId: string,
  status: ChallengeStatus
): Promise<void> {
  const path = `users/${uid}/challenges/${challengeId}`;
  const ref = doc(db, 'users', uid, 'challenges', challengeId);
  try {
    await updateDoc(ref, {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChallengeAndDeposits(
  uid: string,
  challengeId: string,
  relatedDeposits: Deposit[]
): Promise<void> {
  const path = `users/${uid}/challenges/${challengeId}`;
  try {
    // Each deposit removes 2 docs (deposit + corresponding history entry), so 200 items = 400 batch ops (< 500 limit)
    const chunkSize = 200;
    for (let i = 0; i < relatedDeposits.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = relatedDeposits.slice(i, i + chunkSize);
      for (const dep of chunk) {
        batch.delete(doc(db, 'users', uid, 'deposits', dep.id));
        batch.delete(doc(db, 'users', uid, 'history', historyIdForDeposit(dep.id)));
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid, 'challenges', challengeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addDepositAtomic(
  uid: string,
  challenge: Challenge,
  input: {
    amountCents: number;
    date: string;
    depositType: DepositType;
    scheduledDate?: string;
    note: string;
  }
): Promise<string> {
  const depositId = generateId('dep');
  const historyId = historyIdForDeposit(depositId);
  const path = `users/${uid}/deposits/${depositId}`;
  const amount = Math.max(1, clampCents(input.amountCents));
  const newSaved = clampCents(challenge.savedAmountCents + amount);
  const newCount = Math.min(100000, challenge.depositCount + 1);
  const cleanName = sanitizeString(challenge.name, VALIDATION_LIMITS.MAX_NAME_LEN);
  const cleanNote = sanitizeString(input.note, VALIDATION_LIMITS.MAX_NOTE_LEN);

  try {
    const batch = writeBatch(db);
    const depositRef = doc(db, 'users', uid, 'deposits', depositId);
    const historyRef = doc(db, 'users', uid, 'history', historyId);
    const challengeRef = doc(db, 'users', uid, 'challenges', challenge.id);

    batch.set(depositRef, {
      userId: uid,
      challengeId: challenge.id,
      challengeName: cleanName,
      amountCents: amount,
      date: input.date,
      depositType: input.depositType,
      scheduledDate: input.scheduledDate ?? '',
      note: cleanNote,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(historyRef, {
      userId: uid,
      sourceId: depositId,
      kind: 'deposit',
      referenceId: challenge.id,
      referenceName: cleanName,
      movementType: input.depositType,
      amountCents: amount,
      date: input.date,
      note: cleanNote,
      createdAt: serverTimestamp(),
    });

    batch.update(challengeRef, {
      savedAmountCents: newSaved,
      depositCount: newCount,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return depositId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDepositAtomic(
  uid: string,
  deposit: Deposit,
  challenge: Challenge | undefined
): Promise<void> {
  const path = `users/${uid}/deposits/${deposit.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'deposits', deposit.id));
    batch.delete(doc(db, 'users', uid, 'history', historyIdForDeposit(deposit.id)));

    if (challenge && challenge.status !== 'completed') {
      const nextSaved = Math.max(0, challenge.savedAmountCents - deposit.amountCents);
      const nextCount = Math.max(0, challenge.depositCount - 1);
      batch.update(doc(db, 'users', uid, 'challenges', challenge.id), {
        savedAmountCents: nextSaved,
        depositCount: nextCount,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createGoal(
  uid: string,
  input: {
    title: string;
    description: string;
    category: string;
    targetAmountCents: number;
    deadline: string;
  }
): Promise<string> {
  const id = generateId('goal');
  const path = `users/${uid}/goals/${id}`;
  const ref = doc(db, 'users', uid, 'goals', id);

  try {
    await setDoc(ref, {
      userId: uid,
      title: sanitizeString(input.title, VALIDATION_LIMITS.MAX_NAME_LEN),
      description: sanitizeString(input.description, VALIDATION_LIMITS.MAX_DESC_LEN),
      category: sanitizeString(input.category, VALIDATION_LIMITS.MAX_CATEGORY_LEN),
      targetAmountCents: Math.max(1, clampCents(input.targetAmountCents)),
      currentAmountCents: 0,
      deadline: input.deadline,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGoalDetails(
  uid: string,
  goalId: string,
  input: {
    title: string;
    description: string;
    category: string;
    targetAmountCents: number;
    deadline: string;
  }
): Promise<void> {
  const path = `users/${uid}/goals/${goalId}`;
  const ref = doc(db, 'users', uid, 'goals', goalId);
  try {
    await updateDoc(ref, {
      title: sanitizeString(input.title, VALIDATION_LIMITS.MAX_NAME_LEN),
      description: sanitizeString(input.description, VALIDATION_LIMITS.MAX_DESC_LEN),
      category: sanitizeString(input.category, VALIDATION_LIMITS.MAX_CATEGORY_LEN),
      targetAmountCents: Math.max(1, clampCents(input.targetAmountCents)),
      deadline: input.deadline,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addGoalContributionAtomic(
  uid: string,
  goal: Goal,
  input: {
    amountCents: number;
    date: string;
    note: string;
    completeIfReached?: boolean;
  }
): Promise<string> {
  const contribId = generateId('gc');
  const historyId = historyIdForGoalContribution(contribId);
  const path = `users/${uid}/goalContributions/${contribId}`;
  const amount = Math.max(1, clampCents(input.amountCents));
  const nextCurrent = clampCents(goal.currentAmountCents + amount);
  const nextStatus =
    input.completeIfReached && nextCurrent >= goal.targetAmountCents ? 'completed' : goal.status;
  const cleanTitle = sanitizeString(goal.title, VALIDATION_LIMITS.MAX_NAME_LEN);
  const cleanNote = sanitizeString(input.note, VALIDATION_LIMITS.MAX_NOTE_LEN);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'goalContributions', contribId), {
      userId: uid,
      goalId: goal.id,
      goalTitle: cleanTitle,
      amountCents: amount,
      date: input.date,
      note: cleanNote,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'history', historyId), {
      userId: uid,
      sourceId: contribId,
      kind: 'goal_contribution',
      referenceId: goal.id,
      referenceName: cleanTitle,
      movementType: 'goal_contribution',
      amountCents: amount,
      date: input.date,
      note: cleanNote,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid, 'goals', goal.id), {
      currentAmountCents: nextCurrent,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return contribId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function completeGoal(uid: string, goalId: string): Promise<void> {
  const path = `users/${uid}/goals/${goalId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'goals', goalId), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGoalAndContributions(
  uid: string,
  goalId: string,
  relatedContributions: GoalContribution[]
): Promise<void> {
  const path = `users/${uid}/goals/${goalId}`;
  try {
    const chunkSize = 200;
    for (let i = 0; i < relatedContributions.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const item of relatedContributions.slice(i, i + chunkSize)) {
        batch.delete(doc(db, 'users', uid, 'goalContributions', item.id));
        batch.delete(doc(db, 'users', uid, 'history', historyIdForGoalContribution(item.id)));
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid, 'goals', goalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function resetAllUserFinancialData(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const subcollections = [
      'history',
      'deposits',
      'goalContributions',
      'challenges',
      'goals',
      'achievements',
    ] as const;

    for (const sub of subcollections) {
      for (let pass = 0; pass < 20; pass++) {
        const snap = await getDocs(
          query(collection(db, 'users', uid, sub), where('userId', '==', uid), limit(400))
        );
        if (snap.empty) break;
        const batch = writeBatch(db);
        for (const d of snap.docs) {
          batch.delete(d.ref);
        }
        await batch.commit();
        if (snap.size < 400) break;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
