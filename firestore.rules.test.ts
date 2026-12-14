/**
 * Phase 0: Security TDD Specification Suite for SOMAÊ Firestore Rules.
 * Verifies the "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 * Intended to run against the Firebase Firestore Emulator with @firebase/rules-unit-testing.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  actorUid: string;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Cross-user PII read on /users/{victim}',
    actorUid: 'attacker_uid',
    emailVerified: true,
    operation: 'get',
    path: '/users/victim_uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email user creating challenge',
    actorUid: 'user_a',
    emailVerified: false,
    operation: 'create',
    path: '/users/user_a/challenges/ch_1',
    payload: {
      userId: 'user_a',
      name: 'Reserva',
      description: '',
      targetAmountCents: 100000,
      savedAmountCents: 0,
      startDate: '2026-01-01',
      endDate: '2026-02-01',
      durationDays: 31,
      frequency: 'weekly',
      mode: 'fixed',
      status: 'active',
      installmentCount: 4,
      firstInstallmentCents: 25000,
      lastInstallmentCents: 25000,
      stepCents: 0,
      customAmountsCents: [],
      depositCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity spoofing with mismatched userId',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/challenges/ch_spoof',
    payload: {
      userId: 'victim_uid',
      name: 'Spoofed',
      targetAmountCents: 50000,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow/ghost field injection (isAdmin: true)',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a',
    payload: {
      displayName: 'User A',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Client-forged createdAt timestamp',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/goals/goal_forged_ts',
    payload: {
      userId: 'user_a',
      title: 'Viagem',
      description: '',
      category: 'Viagem',
      targetAmountCents: 200000,
      currentAmountCents: 0,
      deadline: '2027-01-01',
      status: 'active',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Negative or float monetary amount in deposit',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/deposits/dep_neg',
    payload: {
      userId: 'user_a',
      challengeId: 'ch_1',
      challengeName: 'Reserva',
      amountCents: -100,
      date: '2026-01-10',
      depositType: 'scheduled',
      scheduledDate: '2026-01-10',
      note: '',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned deposit referencing nonexistent challenge',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/deposits/dep_orphan',
    payload: {
      userId: 'user_a',
      challengeId: 'nonexistent_challenge_id',
      challengeName: 'Fantasma',
      amountCents: 5000,
      date: '2026-01-10',
      depositType: 'extra',
      scheduledDate: '',
      note: '',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Terminal state tampering on completed challenge',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a/challenges/ch_completed',
    payload: {
      status: 'active',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable createdAt field modification',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a/challenges/ch_1',
    payload: {
      createdAt: '2025-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Path ID poisoning with disallowed characters',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/challenges/invalid$id!@#',
    payload: {
      userId: 'user_a',
      name: 'Teste',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Array type poisoning on customAmountsCents',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/challenges/ch_bad_array',
    payload: {
      userId: 'user_a',
      customAmountsCents: ['not-an-int'],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-user list query scraping on deposits',
    actorUid: 'attacker_uid',
    emailVerified: true,
    operation: 'list',
    path: '/users/victim_uid/deposits',
    expected: 'PERMISSION_DENIED',
  },
];
