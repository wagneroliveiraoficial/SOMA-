import type { Timestamp } from 'firebase/firestore';

export type NavSection =
  | 'inicio'
  | 'desafios'
  | 'criar-desafio'
  | 'calendario'
  | 'depositos'
  | 'historico'
  | 'metas'
  | 'relatorios'
  | 'conquistas'
  | 'configuracoes';

export type ChallengeFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly';
export type ChallengeMode = 'fixed' | 'custom' | 'progressive';
export type ChallengeStatus = 'active' | 'paused' | 'completed';
export type DepositType = 'scheduled' | 'partial' | 'extra';
export type GoalStatus = 'active' | 'completed';

export type InstallmentStatus = 'realizado' | 'programado' | 'pendente' | 'atrasado';

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const VALIDATION_LIMITS = {
  MIN_CENTS: 1, // R$ 0,01
  MAX_CENTS: 100_000_000_000, // R$ 1.000.000.000,00
  MIN_NAME_LEN: 2,
  MAX_NAME_LEN: 100,
  MAX_DESC_LEN: 500,
  MAX_NOTE_LEN: 300,
  MIN_CATEGORY_LEN: 2,
  MAX_CATEGORY_LEN: 50,
  MAX_DISPLAY_NAME_LEN: 100,
  MIN_DURATION_DAYS: 1,
  MAX_DURATION_DAYS: 36500,
  MAX_INSTALLMENTS: 36500,
  MAX_CUSTOM_AMOUNTS: 120,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
} as const;

export type ThemePreference = 'light' | 'dark' | 'system';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  currency: 'BRL';
  monthlyTargetCents: number;
  notificationsEnabled: boolean;
  weekStartsOnMonday: boolean;
  themePreference?: ThemePreference;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Challenge {
  id: string;
  userId: string;
  name: string;
  description: string;
  targetAmountCents: number;
  savedAmountCents: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  durationDays: number;
  frequency: ChallengeFrequency;
  mode: ChallengeMode;
  status: ChallengeStatus;
  installmentCount: number;
  firstInstallmentCents: number;
  lastInstallmentCents: number;
  stepCents: number;
  customAmountsCents: number[];
  customDates?: string[];
  recalculatedFromDate?: string; // YYYY-MM-DD or ''
  preservedSavedCents?: number;
  depositCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Deposit {
  id: string;
  userId: string;
  challengeId: string;
  challengeName: string;
  amountCents: number;
  date: string; // YYYY-MM-DD
  depositType: DepositType;
  scheduledDate: string; // YYYY-MM-DD or ''
  note: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Goal {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  targetAmountCents: number;
  currentAmountCents: number;
  deadline: string; // YYYY-MM-DD
  status: GoalStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface GoalContribution {
  id: string;
  userId: string;
  goalId: string;
  goalTitle: string;
  amountCents: number;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt?: Timestamp | null;
}

export interface PersistedHistoryRecord {
  id: string;
  userId: string;
  sourceId: string;
  kind: 'deposit' | 'goal_contribution';
  referenceId: string;
  referenceName: string;
  movementType: 'scheduled' | 'partial' | 'extra' | 'goal_contribution';
  amountCents: number;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt?: Timestamp | null;
}

export interface PersistedAchievement {
  id: string;
  userId: string;
  achievementId: string;
  title: string;
  category: 'inicio' | 'consistencia' | 'economia' | 'conclusao';
  unlockedAt?: Timestamp | null;
}

export interface PlannedInstallment {
  index: number;
  date: string; // YYYY-MM-DD
  plannedAmountCents: number;
  cumulativeTargetCents: number;
}

export interface CalendarInstallment extends PlannedInstallment {
  challengeId: string;
  challengeName: string;
  challengeStatus: ChallengeStatus;
  status: InstallmentStatus;
  paidAmountCents: number;
}

export interface HistoryEntry {
  id: string;
  kind: 'deposit' | 'goal_contribution';
  date: string;
  amountCents: number;
  referenceId: string;
  referenceName: string;
  movementType: 'scheduled' | 'partial' | 'extra' | 'goal_contribution';
  note: string;
  createdAtMs: number;
  sourceChallengeStatus?: ChallengeStatus;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  category: 'inicio' | 'consistencia' | 'economia' | 'conclusao';
  unlocked: boolean;
  unlockedAtMs?: number | null;
  progressCurrent: number;
  progressTarget: number;
  progressLabel: string;
  iconKey:
    | 'spark'
    | 'flag'
    | 'flame'
    | 'coins'
    | 'trophy'
    | 'target'
    | 'plus'
    | 'crown';
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
