import assert from 'node:assert/strict';
import type { Challenge, ChallengeFrequency, Deposit } from '../types/somae';
import {
  buildChallengeCalendarInstallments,
  computeFixedTargetFromDeposit,
  computeProgressiveTargetFromStep,
  generateScheduleDates,
  isValidCalendarDateISO,
  simulateChallengeEditPlan,
  simulateChallengePlan,
  validateChallengePlanInput,
} from './schedule';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}`);
    throw err;
  }
}

// 1. Strict Calendar Date Validation
test('isValidCalendarDateISO rejects invalid calendar dates and accepts leap year', () => {
  assert.equal(isValidCalendarDateISO('2026-02-28'), true);
  assert.equal(isValidCalendarDateISO('2026-02-29'), false); // 2026 is not leap
  assert.equal(isValidCalendarDateISO('2028-02-29'), true); // 2028 is leap
  assert.equal(isValidCalendarDateISO('2026-04-31'), false);
  assert.equal(isValidCalendarDateISO('2026-13-01'), false);
  assert.equal(isValidCalendarDateISO('2026-00-10'), false);
  assert.equal(isValidCalendarDateISO('2026-1-5'), false);
  assert.equal(isValidCalendarDateISO(''), false);
  assert.equal(isValidCalendarDateISO('abc-de-fg'), false);
});

// 2. Fixed Mode Exact Centavo Sums across all frequencies, odd cents, and extreme durations
test('FIXED mode guarantees exact centavo sum across odd amounts, all frequencies, and long durations', () => {
  const frequencies: ChallengeFrequency[] = ['daily', 'weekly', 'biweekly', 'monthly'];
  const targets = [7, 100, 101, 333, 10_001, 33_333, 123_456, 999_999_99];
  const durations = [1, 7, 15, 30, 90, 365, 1825, 5475]; // up to 15 years

  for (const frequency of frequencies) {
    for (const durationDays of durations) {
      const { dates } = generateScheduleDates('2026-01-31', durationDays, frequency);
      for (const target of targets) {
        if (target < dates.length) continue;
        const sim = simulateChallengePlan({
          targetAmountCents: target,
          startDate: '2026-01-31',
          durationDays,
          frequency,
          mode: 'fixed',
        });

        const sum = sim.installments.reduce((acc, i) => acc + i.plannedAmountCents, 0);
        assert.equal(sum, target, `Fixed sum mismatch for target=${target}, freq=${frequency}, days=${durationDays}`);
        assert.equal(sim.totalPlannedCents, target);
        assert.equal(sim.differenceCents, 0);
        assert.equal(sim.isExactMatch, true);
        assert.equal(sim.installments[sim.installments.length - 1].cumulativeTargetCents, target);
        // Max spread between any two fixed installments is at most 1 centavo
        assert.ok(sim.maxInstallmentCents - sim.minInstallmentCents <= 1);
        assert.ok(sim.minInstallmentCents >= 1);
      }
    }
  }
});

// 3. Fixed Mode Constant Deposit Value helper
test('FIXED mode constant deposit helper produces exact multiple target', () => {
  const res = computeFixedTargetFromDeposit({
    constantDepositCents: 3750, // R$ 37,50
    startDate: '2026-01-01',
    durationDays: 90,
    frequency: 'weekly',
  });
  assert.equal(res.installmentCount, 13);
  assert.equal(res.targetAmountCents, 13 * 3750);

  const sim = simulateChallengePlan({
    targetAmountCents: res.targetAmountCents,
    startDate: '2026-01-01',
    durationDays: 90,
    frequency: 'weekly',
    mode: 'fixed',
  });
  assert.equal(sim.firstInstallmentCents, 3750);
  assert.equal(sim.lastInstallmentCents, 3750);
  assert.equal(sim.totalPlannedCents, res.targetAmountCents);
});

// 4. Progressive Mode Exact Centavo Sums & Strict Monotonic Non-Decreasing Guarantee
test('PROGRESSIVE mode guarantees exact centavo sum and monotonic non-decreasing installments', () => {
  const frequencies: ChallengeFrequency[] = ['daily', 'weekly', 'biweekly', 'monthly'];
  const targets = [500, 1001, 33333, 100001, 500000, 1234567];
  const durations = [1, 7, 30, 90, 365, 1095];

  for (const frequency of frequencies) {
    for (const durationDays of durations) {
      const { dates } = generateScheduleDates('2026-03-01', durationDays, frequency);
      for (const target of targets) {
        if (target < dates.length) continue;
        const sim = simulateChallengePlan({
          targetAmountCents: target,
          startDate: '2026-03-01',
          durationDays,
          frequency,
          mode: 'progressive',
        });

        const sum = sim.installments.reduce((acc, i) => acc + i.plannedAmountCents, 0);
        assert.equal(sum, target, `Progressive sum mismatch for target=${target}, freq=${frequency}, days=${durationDays}`);
        assert.equal(sim.totalPlannedCents, target);
        assert.equal(sim.isExactMatch, true);
        assert.equal(sim.installments[sim.installments.length - 1].cumulativeTargetCents, target);

        // Verify monotonicity and strictly positive amounts
        for (let i = 0; i < sim.installments.length; i++) {
          assert.ok(sim.installments[i].plannedAmountCents >= 1);
          if (i > 0) {
            assert.ok(
              sim.installments[i].plannedAmountCents >= sim.installments[i - 1].plannedAmountCents,
              `Monotonicity broken at index ${i} for target=${target}, n=${sim.installmentCount}`
            );
          }
        }
      }
    }
  }
});

// 5. Progressive Mode with explicit initial + step helper
test('PROGRESSIVE mode initial + step helper computes exact arithmetic progression total', () => {
  const res = computeProgressiveTargetFromStep({
    initialCents: 1000, // R$ 10,00
    stepCents: 500, // +R$ 5,00 per week
    startDate: '2026-01-01',
    durationDays: 70, // 10 weekly deposits
    frequency: 'weekly',
  });
  // Sum of 10, 15, 20, 25, 30, 35, 40, 45, 50, 55 = 325.00 = 32500 cents
  assert.equal(res.installmentCount, 10);
  assert.equal(res.targetAmountCents, 32500);
  assert.equal(res.lastInstallmentCents, 5500);

  const sim = simulateChallengePlan({
    targetAmountCents: res.targetAmountCents,
    startDate: '2026-01-01',
    durationDays: 70,
    frequency: 'weekly',
    mode: 'progressive',
    progressiveInitialCents: 1000,
  });
  assert.equal(sim.firstInstallmentCents, 1000);
  assert.equal(sim.lastInstallmentCents, 5500);
  assert.equal(sim.stepCents, 500);
  assert.equal(sim.totalPlannedCents, 32500);
});

// 6. Custom Mode with manual dates and amounts
test('CUSTOM mode sorts manual dates chronologically and checks exact centavo reconciliation', () => {
  const sim = simulateChallengePlan({
    targetAmountCents: 45050,
    startDate: '2026-06-01',
    durationDays: 30,
    frequency: 'weekly',
    mode: 'custom',
    customEntries: [
      { date: '2026-07-15', amountCents: 20050 },
      { date: '2026-06-05', amountCents: 10000 },
      { date: '2026-06-20', amountCents: 15000 },
    ],
  });

  assert.equal(sim.installmentCount, 3);
  assert.equal(sim.installments[0].date, '2026-06-05');
  assert.equal(sim.installments[1].date, '2026-06-20');
  assert.equal(sim.installments[2].date, '2026-07-15');
  assert.equal(sim.startDate, '2026-06-05');
  assert.equal(sim.endDate, '2026-07-15');
  assert.equal(sim.totalPlannedCents, 45050);
  assert.equal(sim.isExactMatch, true);
  assert.equal(sim.installments[2].cumulativeTargetCents, 45050);
});

// 7. Validation guards against negatives, invalid dates, and inconsistent plans
test('validateChallengePlanInput blocks negative values, invalid dates, and inconsistent sums', () => {
  // Negative meta
  const negTarget = validateChallengePlanInput({
    name: 'Reserva',
    description: '',
    targetAmountCents: -500,
    startDate: '2026-05-01',
    durationDays: 30,
    frequency: 'weekly',
    mode: 'fixed',
  });
  assert.equal(negTarget.valid, false);
  assert.ok(negTarget.errors.target);

  // Invalid date (Feb 30)
  const badDate = validateChallengePlanInput({
    name: 'Reserva',
    description: '',
    targetAmountCents: 10000,
    startDate: '2026-02-30',
    durationDays: 30,
    frequency: 'weekly',
    mode: 'fixed',
  });
  assert.equal(badDate.valid, false);
  assert.ok(badDate.errors.startDate);

  // Negative duration
  const badDuration = validateChallengePlanInput({
    name: 'Reserva',
    description: '',
    targetAmountCents: 10000,
    startDate: '2026-05-01',
    durationDays: -10,
    frequency: 'weekly',
    mode: 'fixed',
  });
  assert.equal(badDuration.valid, false);
  assert.ok(badDuration.errors.durationDays);

  // Target too small for number of deposits (5 cents across 10 daily deposits)
  const tinyTarget = validateChallengePlanInput({
    name: 'Mini',
    description: '',
    targetAmountCents: 5,
    startDate: '2026-05-01',
    durationDays: 10,
    frequency: 'daily',
    mode: 'fixed',
  });
  assert.equal(tinyTarget.valid, false);
  assert.ok(tinyTarget.errors.target);

  // Progressive initial exceeding average (would decrease instead of increase)
  const badProg = validateChallengePlanInput({
    name: 'Progresso',
    description: '',
    targetAmountCents: 10000,
    startDate: '2026-05-01',
    durationDays: 70, // 10 weekly -> avg R$ 10,00
    frequency: 'weekly',
    mode: 'progressive',
    progressiveInitialCents: 1500, // R$ 15,00 > R$ 10,00 avg!
  });
  assert.equal(badProg.valid, false);
  assert.ok(badProg.errors.progressiveInitial);

  // Custom sum mismatch
  const badCustomSum = validateChallengePlanInput({
    name: 'Personalizado',
    description: '',
    targetAmountCents: 30000,
    startDate: '2026-05-01',
    durationDays: 30,
    frequency: 'weekly',
    mode: 'custom',
    customEntries: [
      { date: '2026-05-01', amountCents: 10000 },
      { date: '2026-05-15', amountCents: 15000 },
    ],
  });
  assert.equal(badCustomSum.valid, false);
  assert.ok(badCustomSum.errors.custom);
});

// 8. Future-Only Recalculation When Editing a Challenge With Existing Deposits
test('simulateChallengeEditPlan preserves existing deposits and recalculates ONLY future installments to exact centavo', () => {
  const originalChallenge: Challenge = {
    id: 'ch_1',
    userId: 'u_1',
    name: 'Viagem',
    description: '',
    targetAmountCents: 100_000, // R$ 1.000,00
    savedAmountCents: 30_000, // R$ 300,00 already deposited
    startDate: '2026-12-01',
    endDate: '2027-02-28',
    durationDays: 90,
    frequency: 'weekly',
    mode: 'fixed',
    status: 'active',
    installmentCount: 13,
    firstInstallmentCents: 7692,
    lastInstallmentCents: 7693,
    stepCents: 0,
    customAmountsCents: [],
    customDates: [],
    recalculatedFromDate: '',
    preservedSavedCents: 0,
    depositCount: 2,
  };

  const existingDeposits: Deposit[] = [
    {
      id: 'dep_1',
      userId: 'u_1',
      challengeId: 'ch_1',
      challengeName: 'Viagem',
      amountCents: 15_000,
      date: '2026-12-01',
      depositType: 'scheduled',
      scheduledDate: '2026-12-01',
      note: '',
    },
    {
      id: 'dep_2',
      userId: 'u_1',
      challengeId: 'ch_1',
      challengeName: 'Viagem',
      amountCents: 15_000,
      date: '2026-12-08',
      depositType: 'scheduled',
      scheduledDate: '2026-12-08',
      note: '',
    },
  ];

  // Attempt to set meta below saved amount -> MUST be blocked
  const invalidShrink = simulateChallengeEditPlan({
    originalChallenge,
    existingDeposits,
    todayISO: '2026-12-13',
    draft: {
      name: 'Viagem',
      description: '',
      targetAmountCents: 20_000, // < 30_000 already saved!
      startDate: '2026-12-01',
      durationDays: 90,
      frequency: 'weekly',
      mode: 'fixed',
    },
  });
  assert.equal(invalidShrink.valid, false);
  assert.ok(invalidShrink.errors.target);

  // Increase meta to R$ 1.500,33 and extend duration to 150 days (progressive mode)
  const validEdit = simulateChallengeEditPlan({
    originalChallenge,
    existingDeposits,
    todayISO: '2026-12-13',
    draft: {
      name: 'Viagem Atualizada',
      description: 'Meta ampliada',
      targetAmountCents: 150_033, // R$ 1.500,33
      startDate: '2026-12-01',
      durationDays: 150,
      frequency: 'weekly',
      mode: 'progressive',
    },
  });

  assert.equal(validEdit.valid, true);
  assert.equal(validEdit.hasPreservedDeposits, true);
  assert.equal(validEdit.preservedSavedCents, 30_000);
  assert.equal(validEdit.remainingTargetCents, 120_033);
  assert.ok(validEdit.futureSimulation);
  assert.ok(validEdit.recalculatedFromDate >= '2026-12-13');

  const futureSum = validEdit.futureSimulation!.installments.reduce(
    (acc, i) => acc + i.plannedAmountCents,
    0
  );
  // Exact invariant: preservedSaved + futureSum === newTargetAmountCents
  assert.equal(validEdit.preservedSavedCents + futureSum, 150_033);
  assert.equal(
    validEdit.futureSimulation!.installments[
      validEdit.futureSimulation!.installments.length - 1
    ].cumulativeTargetCents,
    150_033
  );

  // Verify calendar reconstruction after saving this edited challenge
  const updatedChallenge: Challenge = {
    ...originalChallenge,
    name: 'Viagem Atualizada',
    targetAmountCents: 150_033,
    endDate: validEdit.newEndDate,
    durationDays: validEdit.newDurationDays,
    mode: 'progressive',
    installmentCount: validEdit.futureSimulation!.installmentCount,
    firstInstallmentCents: validEdit.futureSimulation!.firstInstallmentCents,
    lastInstallmentCents: validEdit.futureSimulation!.lastInstallmentCents,
    stepCents: validEdit.futureSimulation!.stepCents,
    recalculatedFromDate: validEdit.recalculatedFromDate,
    preservedSavedCents: validEdit.preservedSavedCents,
  };

  const calBeforeNewDep = buildChallengeCalendarInstallments(
    updatedChallenge,
    existingDeposits,
    '2026-12-13'
  );
  const realizedBefore = calBeforeNewDep.filter((i) => i.status === 'realizado');
  const unpaidBefore = calBeforeNewDep.filter((i) => i.status !== 'realizado');

  assert.equal(realizedBefore.length, 2); // Both original deposits preserved!
  assert.equal(
    realizedBefore.reduce((s, i) => s + i.paidAmountCents, 0),
    30_000
  );
  assert.equal(unpaidBefore.length, validEdit.futureSimulation!.installmentCount);
  assert.equal(
    unpaidBefore.reduce((s, i) => s + i.plannedAmountCents, 0),
    120_033
  );

  // Now simulate adding a NEW deposit after recalculation matching the first future installment
  const firstFuture = unpaidBefore[0];
  const withNewDeposit: Deposit[] = [
    ...existingDeposits,
    {
      id: 'dep_3',
      userId: 'u_1',
      challengeId: 'ch_1',
      challengeName: 'Viagem Atualizada',
      amountCents: firstFuture.plannedAmountCents,
      date: firstFuture.date,
      depositType: 'scheduled',
      scheduledDate: firstFuture.date,
      note: '',
    },
  ];
  const calAfterNewDep = buildChallengeCalendarInstallments(
    { ...updatedChallenge, savedAmountCents: 30_000 + firstFuture.plannedAmountCents, depositCount: 3 },
    withNewDeposit,
    '2026-12-13'
  );
  assert.equal(calAfterNewDep.filter((i) => i.status === 'realizado').length, 3);
  assert.equal(
    calAfterNewDep.filter((i) => i.status !== 'realizado').length,
    validEdit.futureSimulation!.installmentCount - 1
  );
});

// 9. Monthly cadence handles end-of-month clamping cleanly (Jan 31 -> Feb 28 -> Mar 31)
test('MONTHLY cadence clamps month-end dates properly without skipping months', () => {
  const { dates } = generateScheduleDates('2026-01-31', 120, 'monthly');
  assert.deepEqual(dates, ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
});

console.log(`\nAll ${passed} challenge calculation & validation tests passed!`);
