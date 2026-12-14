import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  ensureUserProfile,
  saveUnlockedAchievement,
  subscribeAchievements,
  subscribeChallenges,
  subscribeDeposits,
  subscribeGoalContributions,
  subscribeGoals,
  subscribeHistory,
  subscribeUserProfile,
} from '../services/firestoreService';
import type {
  Challenge,
  Deposit,
  Goal,
  GoalContribution,
  HistoryEntry,
  PersistedAchievement,
  PersistedHistoryRecord,
  ThemePreference,
  ToastMessage,
  UserProfile,
} from '../types/somae';
import { computeAchievements } from '../utils/schedule';
import { useTheme } from './ThemeContext';

function mapAuthErrorToMessage(code: string): { title: string; description: string } {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        title: 'Credenciais inválidas',
        description: 'Verifique seu e-mail e senha e tente novamente.',
      };
    case 'auth/email-already-in-use':
      return {
        title: 'E-mail já cadastrado',
        description: 'Já existe uma conta com este e-mail. Tente entrar ou recuperar sua senha.',
      };
    case 'auth/invalid-email':
      return {
        title: 'E-mail inválido',
        description: 'Informe um endereço de e-mail válido.',
      };
    case 'auth/weak-password':
      return {
        title: 'Senha muito fraca',
        description: 'Use uma senha com pelo menos 6 caracteres.',
      };
    case 'auth/too-many-requests':
      return {
        title: 'Muitas tentativas',
        description: 'Aguarde alguns minutos antes de tentar novamente.',
      };
    case 'auth/operation-not-allowed':
      return {
        title: 'Login por e-mail não ativado',
        description:
          'Ative o provedor E-mail/Senha no Firebase Console (Authentication → Sign-in method) ou entre com Google.',
      };
    case 'auth/network-request-failed':
      return {
        title: 'Sem conexão',
        description: 'Verifique sua internet e tente novamente.',
      };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        title: 'Login cancelado',
        description: 'Você fechou a janela antes de concluir o acesso.',
      };
    case 'auth/popup-blocked':
      return {
        title: 'Pop-up bloqueado',
        description: 'Permita pop-ups no navegador ou entre usando e-mail e senha.',
      };
    default:
      return {
        title: 'Não foi possível autenticar',
        description: 'Ocorreu um erro inesperado. Tente novamente em instantes.',
      };
  }
}

interface SomaeContextValue {
  user: User | null;
  emailVerified: boolean;
  authReady: boolean;
  authLoading: boolean;
  profile: UserProfile | null;
  challenges: Challenge[];
  deposits: Deposit[];
  goals: Goal[];
  goalContributions: GoalContribution[];
  persistedHistory: PersistedHistoryRecord[];
  persistedAchievements: PersistedAchievement[];
  history: HistoryEntry[];
  dataLoading: boolean;
  toasts: ToastMessage[];
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshEmailVerification: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  showToast: (type: ToastMessage['type'], title: string, description?: string) => void;
  dismissToast: (id: string) => void;
}

const SomaeContext = createContext<SomaeContextValue | null>(null);

export function SomaeProvider({ children }: { children: React.ReactNode }) {
  const { preference: localThemePreference, setPreference: setLocalThemePreference } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalContributions, setGoalContributions] = useState<GoalContribution[]>([]);
  const [persistedHistory, setPersistedHistory] = useState<PersistedHistoryRecord[]>([]);
  const [persistedAchievements, setPersistedAchievements] = useState<PersistedAchievement[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const lastSyncedThemeRef = useRef<ThemePreference | null>(null);
  const savingAchievementIdsRef = useRef<Set<string>>(new Set());
  const localThemeRef = useRef<ThemePreference>(localThemePreference);
  localThemeRef.current = localThemePreference;

  if (fatalError) {
    throw fatalError;
  }

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setChallenges([]);
        setDeposits([]);
        setGoals([]);
        setGoalContributions([]);
        setPersistedHistory([]);
        setPersistedAchievements([]);
        setDataLoading(false);
        lastSyncedThemeRef.current = null;
        savingAchievementIdsRef.current.clear();
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;
  const userEmail = user?.email ?? '';
  const userDisplayName = user?.displayName ?? '';

  // Sync Firestore subscriptions strictly for authenticated + email-verified users
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) return;

    let cancelled = false;
    const unsubs: Array<() => void> = [];
    setDataLoading(true);
    savingAchievementIdsRef.current.clear();

    const handleSubError = (err: Error) => {
      if (!cancelled) {
        setFatalError(err);
      }
    };

    const startSync = async () => {
      try {
        await ensureUserProfile({
          uid,
          displayName: userDisplayName || userEmail.split('@')[0] || 'Usuário',
          email: userEmail || `${uid}@somae.local`,
          themePreference: localThemeRef.current,
        });

        if (cancelled) return;

        const loadedFlags = {
          profile: false,
          challenges: false,
          deposits: false,
          goals: false,
          goalContributions: false,
          history: false,
          achievements: false,
        };

        const checkDone = () => {
          if (
            loadedFlags.profile &&
            loadedFlags.challenges &&
            loadedFlags.deposits &&
            loadedFlags.goals &&
            loadedFlags.goalContributions &&
            loadedFlags.history &&
            loadedFlags.achievements
          ) {
            setDataLoading(false);
          }
        };

        unsubs.push(
          subscribeUserProfile(
            uid,
            (data) => {
              setProfile(data);
              loadedFlags.profile = true;
              checkDone();
            },
            handleSubError
          )
        );

        unsubs.push(
          subscribeChallenges(
            uid,
            (items) => {
              setChallenges(items);
              loadedFlags.challenges = true;
              checkDone();
            },
            handleSubError
          )
        );

        unsubs.push(
          subscribeDeposits(
            uid,
            (items) => {
              setDeposits(items);
              loadedFlags.deposits = true;
              checkDone();
            },
            handleSubError
          )
        );

        unsubs.push(
          subscribeGoals(
            uid,
            (items) => {
              setGoals(items);
              loadedFlags.goals = true;
              checkDone();
            },
            handleSubError
          )
        );

        unsubs.push(
          subscribeGoalContributions(
            uid,
            (items) => {
              setGoalContributions(items);
              loadedFlags.goalContributions = true;
              checkDone();
            },
            handleSubError
          )
        );

        unsubs.push(
          subscribeHistory(
            uid,
            (items) => {
              setPersistedHistory(items);
              loadedFlags.history = true;
              checkDone();
            },
            handleSubError
          )
        );

        unsubs.push(
          subscribeAchievements(
            uid,
            (items) => {
              setPersistedAchievements(items);
              loadedFlags.achievements = true;
              checkDone();
            },
            handleSubError
          )
        );
      } catch (err) {
        if (!cancelled) {
          setDataLoading(false);
          if (err instanceof Error) {
            setFatalError(err);
          }
        }
      }
    };

    void startSync();

    return () => {
      cancelled = true;
      for (const u of unsubs) {
        u();
      }
    };
  }, [authReady, uid, emailVerified, userEmail, userDisplayName]);

  // Apply persisted cloud theme preference when loaded from Firestore
  useEffect(() => {
    const cloudPref = profile?.themePreference;
    if (
      (cloudPref === 'light' || cloudPref === 'dark' || cloudPref === 'system') &&
      cloudPref !== lastSyncedThemeRef.current
    ) {
      lastSyncedThemeRef.current = cloudPref;
      setLocalThemePreference(cloudPref);
    }
  }, [profile?.themePreference, setLocalThemePreference]);

  // Persist genuinely unlocked achievements to Cloud Firestore (never seeds empty accounts)
  const computedAchievements = useMemo(
    () => computeAchievements(challenges, deposits, goals),
    [challenges, deposits, goals]
  );

  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !profile || dataLoading) return;

    const existingIds = new Set(persistedAchievements.map((a) => a.achievementId));
    const newlyUnlocked = computedAchievements.filter(
      (a) => a.unlocked && !existingIds.has(a.id) && !savingAchievementIdsRef.current.has(a.id)
    );

    if (newlyUnlocked.length === 0) return;

    for (const ach of newlyUnlocked) {
      savingAchievementIdsRef.current.add(ach.id);
      void saveUnlockedAchievement(uid, {
        achievementId: ach.id,
        title: ach.title,
        category: ach.category,
      }).catch(() => {
        savingAchievementIdsRef.current.delete(ach.id);
      });
    }
  }, [authReady, uid, emailVerified, profile, dataLoading, computedAchievements, persistedAchievements]);

  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('success', 'Bem-vindo ao SOMAÊ', 'Sua conta foi conectada com segurança.');
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      const mapped = mapAuthErrorToMessage(code);
      showToast(
        code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request'
          ? 'info'
          : 'error',
        mapped.title,
        mapped.description
      );
    } finally {
      setAuthLoading(false);
    }
  }, [showToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setAuthLoading(true);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (cred.user.emailVerified) {
          showToast('success', 'Bem-vindo de volta', 'Sua conta foi conectada com segurança.');
        } else {
          showToast(
            'info',
            'Confirme seu e-mail',
            'Acesse o link enviado para sua caixa de entrada para liberar sua conta.'
          );
        }
        return true;
      } catch (error) {
        const code = (error as { code?: string })?.code ?? '';
        const mapped = mapAuthErrorToMessage(code);
        showToast('error', mapped.title, mapped.description);
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [showToast]
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string): Promise<boolean> => {
      setAuthLoading(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = name.trim().slice(0, 100);
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // User can trigger resend from the verification screen
        }
        showToast(
          'success',
          'Conta criada com sucesso',
          'Enviamos um link de confirmação para o seu e-mail.'
        );
        return true;
      } catch (error) {
        const code = (error as { code?: string })?.code ?? '';
        const mapped = mapAuthErrorToMessage(code);
        showToast('error', mapped.title, mapped.description);
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [showToast]
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<boolean> => {
      setAuthLoading(true);
      try {
        await sendPasswordResetEmail(auth, email.trim());
        showToast(
          'success',
          'E-mail de recuperação enviado',
          'Verifique sua caixa de entrada e spam para redefinir sua senha.'
        );
        return true;
      } catch (error) {
        const code = (error as { code?: string })?.code ?? '';
        const mapped = mapAuthErrorToMessage(code);
        showToast('error', mapped.title, mapped.description);
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [showToast]
  );

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthLoading(true);
    try {
      await sendEmailVerification(current);
      showToast(
        'success',
        'Link reenviado',
        `Enviamos um novo e-mail de confirmação para ${current.email}.`
      );
      return true;
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      const mapped = mapAuthErrorToMessage(code);
      showToast('error', mapped.title, mapped.description);
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, [showToast]);

  const refreshEmailVerification = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthLoading(true);
    try {
      await current.reload();
      await current.getIdToken(true);
      const isNowVerified = Boolean(auth.currentUser?.emailVerified);
      setEmailVerified(isNowVerified);
      if (isNowVerified) {
        showToast('success', 'E-mail confirmado', 'Bem-vindo ao SOMAÊ!');
      } else {
        showToast(
          'info',
          'Ainda não confirmado',
          'Clique no link recebido no seu e-mail e tente verificar novamente.'
        );
      }
      return isNowVerified;
    } catch {
      showToast('error', 'Erro ao verificar', 'Tente novamente em instantes.');
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      showToast('info', 'Sessão encerrada', 'Você saiu da sua conta com segurança.');
    } catch {
      showToast('error', 'Erro ao sair', 'Tente novamente em alguns segundos.');
    }
  }, [showToast]);

  // Merge persisted /history collection with legacy deposits & goalContributions (preserves 100% of existing data)
  const history = useMemo<HistoryEntry[]>(() => {
    const challengeStatusMap = new Map(challenges.map((c) => [c.id, c.status]));
    const mergedMap = new Map<string, HistoryEntry>();

    for (const rec of persistedHistory) {
      const key = `${rec.kind}_${rec.sourceId}`;
      mergedMap.set(key, {
        id: rec.sourceId,
        kind: rec.kind,
        date: rec.date,
        amountCents: rec.amountCents,
        referenceId: rec.referenceId,
        referenceName: rec.referenceName,
        movementType: rec.movementType,
        note: rec.note,
        createdAtMs: rec.createdAt?.toMillis?.() ?? 0,
        sourceChallengeStatus:
          rec.kind === 'deposit' ? challengeStatusMap.get(rec.referenceId) : undefined,
      });
    }

    for (const d of deposits) {
      const key = `deposit_${d.id}`;
      if (!mergedMap.has(key)) {
        mergedMap.set(key, {
          id: d.id,
          kind: 'deposit',
          date: d.date,
          amountCents: d.amountCents,
          referenceId: d.challengeId,
          referenceName: d.challengeName,
          movementType: d.depositType,
          note: d.note,
          createdAtMs: d.createdAt?.toMillis?.() ?? 0,
          sourceChallengeStatus: challengeStatusMap.get(d.challengeId),
        });
      }
    }

    for (const gc of goalContributions) {
      const key = `goal_contribution_${gc.id}`;
      if (!mergedMap.has(key)) {
        mergedMap.set(key, {
          id: gc.id,
          kind: 'goal_contribution',
          date: gc.date,
          amountCents: gc.amountCents,
          referenceId: gc.goalId,
          referenceName: gc.goalTitle,
          movementType: 'goal_contribution',
          note: gc.note,
          createdAtMs: gc.createdAt?.toMillis?.() ?? 0,
        });
      }
    }

    return Array.from(mergedMap.values()).sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [challenges, deposits, goalContributions, persistedHistory]);

  const value = useMemo<SomaeContextValue>(
    () => ({
      user,
      emailVerified,
      authReady,
      authLoading,
      profile,
      challenges,
      deposits,
      goals,
      goalContributions,
      persistedHistory,
      persistedAchievements,
      history,
      dataLoading,
      toasts,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshEmailVerification,
      signOutUser,
      showToast,
      dismissToast,
    }),
    [
      user,
      emailVerified,
      authReady,
      authLoading,
      profile,
      challenges,
      deposits,
      goals,
      goalContributions,
      persistedHistory,
      persistedAchievements,
      history,
      dataLoading,
      toasts,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshEmailVerification,
      signOutUser,
      showToast,
      dismissToast,
    ]
  );

  return <SomaeContext.Provider value={value}>{children}</SomaeContext.Provider>;
}

export function useSomae(): SomaeContextValue {
  const ctx = useContext(SomaeContext);
  if (!ctx) {
    throw new Error('useSomae must be used inside SomaeProvider');
  }
  return ctx;
}
