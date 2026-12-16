import { describe, expect, it } from 'vitest';

import { buildEnemyIntelView } from '../application/enemy-intel.ts';
import {
  type BattleConfig,
  buildBattlePlan,
  type Character,
  type CommandType,
  createBattleConfig,
  createBattleState,
  DEFAULT_BATTLE_CONFIG,
  initializeBattle,
  resolveAllCommands,
  resolveNextCommand,
  runClashToRoundEnd,
  startClashPhase,
  submitBattlePlans,
  updateCharacterInStrategy,
} from '../index.ts';

function makeFighter(id: string, overrides: Partial<Character['stats']> = {}): Character {
  return {
    id,
    name: id,
    stats: {
      hp: 100,
      mp: 10,
      ep: 10,
      rp: 10,
      generalAtk: 10,
      elementalAtk: {
        water: 5,
        fire: 5,
        earth: 5,
      },
      ...overrides,
    },
  };
}

function makeBattleTestConfig(): BattleConfig {
  return createBattleConfig({
    requiredCommandSlots: 6,
    commandPool: { AW: 2, AF: 2, AE: 2, D: 1, B: 1 },
    damage: {
      baseAttackDamage: { water: 5, fire: 5, earth: 5 },
      defendVsBreakGeneralAtkMultiplier: 2,
    },
    rp: {
      sameAttributeClashLoss: 5,
      attackVsDefendAttackerLoss: 4,
      attackVsDefendDefenderGain: 2,
      defendVsBreakDefenderLoss: 5,
    },
    ep: {
      commandCost: { AW: 1, AF: 1, AE: 1, D: 1, B: 1 },
      attackSuccessRecovery: 1,
      defendVsBreakGain: 3,
    },
    skills: [
      {
        id: 'flame',
        name: '火焰',
        sequence: ['AF', 'AF'],
        mpCost: 4,
        effects: [{ type: 'unconfigured' }],
      },
      {
        id: 'torrent',
        name: '急流',
        sequence: ['AW', 'AW'],
        mpCost: 3,
        effects: [{ type: 'unconfigured' }],
      },
      {
        id: 'thorn',
        name: '荊棘',
        sequence: ['AE', 'AE'],
        mpCost: 3,
        effects: [{ type: 'unconfigured' }],
      },
    ],
  });
}

describe('battle-engine', () => {
  it('does not mutate input character objects and resolves steps sequentially', () => {
    const config = makeBattleTestConfig();
    const charA = makeFighter('A', { hp: 100, mp: 10, ep: 10, rp: 10 });
    const charB = makeFighter('B', { hp: 100, mp: 10, ep: 10, rp: 10 });
    const snapshotA = structuredClone(charA);
    const snapshotB = structuredClone(charB);

    const initialState = createBattleState({ playerA: charA, playerB: charB }, config);

    const seqA: readonly CommandType[] = ['AF', 'AF', 'AW', 'AE', 'D', 'B'];
    const seqB: readonly CommandType[] = ['AE', 'AE', 'AW', 'AF', 'D', 'B'];
    const planA = buildBattlePlan({
      commands: seqA,
      skillPlacements: [{ skillId: 'flame', startSlot: 0 }],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'a',
    });
    const planB = buildBattlePlan({
      commands: seqB,
      skillPlacements: [{ skillId: 'thorn', startSlot: 0 }],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'b',
    });

    const clashState = startClashPhase(initialState, {
      playerA: planA,
      playerB: planB,
    });
    const step0 = resolveNextCommand(clashState);

    // Input objects remain untouched
    expect(charA).toEqual(snapshotA);
    expect(charB).toEqual(snapshotB);

    // Slot 0: AF (A) beats AE (B) -> B takes 5 + 10 + 5 = 20 HP damage
    expect(step0.lastEvent?.slotIndex).toBe(0);
    expect(step0.state.fighters.playerB.hp).toBe(80);
    expect(step0.state.fighters.playerA.hp).toBe(100);
    expect(step0.state.currentSlotIndex).toBe(1);

    // Run remaining 5 commands -> completes round 1 with both HP > 0 and returns to strategy for round 2
    const endOfRound = resolveAllCommands(step0.state);
    expect(endOfRound.events).toHaveLength(6);
    expect(endOfRound.outcome).toEqual({ status: 'in_progress' });
    expect(endOfRound.state.phase).toBe('strategy');
    expect(endOfRound.state.roundNumber).toBe(2);
    expect(endOfRound.state.fighters.playerA.plan).toBeNull();
    expect(endOfRound.state.fighters.playerA.ep.reserved).toBe(0);
    expect(endOfRound.state.fighters.playerA.mp.reserved).toBe(0);
    // Player A's flame skill [0,1] succeeded (won slot 0 & slot 1, 0 HP damage) -> consumed 4 MP
    expect(endOfRound.state.fighters.playerA.mp.current).toBe(6);
    // Player B's thorn skill [0,1] failed (took HP damage) -> released 3 MP, current stays 10
    expect(endOfRound.state.fighters.playerB.mp.current).toBe(10);
  });

  it('applies RP=0 1.5x multiplier ONLY starting on the NEXT command after RP reaches 0 (both Defend vs Break and Same-Attribute)', () => {
    const config = makeBattleTestConfig();
    // Player A starts with RP = 5.
    // Slot 0: A plays D, B plays B -> Defend vs Break drops A's RP 5 -> 0 and deals Break raw 20.
    //   Because A's RP was 5 at step 0 start, NO 1.5x multiplier on step 0!
    // Slot 1: A plays AF, B plays AW -> Water beats Fire -> raw 20, A's RP is now 0 at step 1 start -> 30 damage!
    const charA = makeFighter('A', { hp: 100, rp: 5 });
    const charB = makeFighter('B', { hp: 100, rp: 10 });

    const state = createBattleState({ playerA: charA, playerB: charB }, config);
    const planA = buildBattlePlan({
      commands: ['D', 'AF', 'AF', 'AW', 'AE', 'B'],
      skillPlacements: [],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'a',
    });
    const planB = buildBattlePlan({
      commands: ['B', 'AW', 'AF', 'AE', 'D', 'AW'],
      skillPlacements: [],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'b',
    });

    const clash = startClashPhase(state, { playerA: planA, playerB: planB });

    const step0 = resolveNextCommand(clash);
    const ev0A = step0.lastEvent!.fighters.playerA;
    expect(ev0A.before.rp).toBe(5);
    expect(ev0A.after.rp).toBe(0);
    expect(ev0A.damageTaken.rpAtStepStart).toBe(5);
    expect(ev0A.damageTaken.rpZeroMultiplierApplied).toBe(false);
    expect(ev0A.damageTaken.finalDamage).toBe(50);
    expect(step0.state.fighters.playerA.hp).toBe(50);

    const step1 = resolveNextCommand(step0.state);
    const ev1A = step1.lastEvent!.fighters.playerA;
    expect(ev1A.before.rp).toBe(0);
    expect(ev1A.damageTaken.rpAtStepStart).toBe(0);
    expect(ev1A.damageTaken.rpZeroMultiplierApplied).toBe(true);
    expect(ev1A.damageTaken.finalDamage).toBe(30);
    expect(step1.state.fighters.playerA.hp).toBe(20);
  });

  it('does not falsely trigger same-attribute RP=0 damage in the very step where RP drops to 0, but DOES trigger on the next same-attribute step', () => {
    const config = makeBattleTestConfig();
    // Both start with RP = 5, sameAttributeClashLoss = 5.
    // Slot 0: AF vs AF -> both RP start at 5 -> neither takes damage, both RP drop 5 -> 0.
    // Slot 1: AW vs AW -> both RP start at 0 -> both take 1.5x damage (30 each).
    const charA = makeFighter('A', { hp: 100, rp: 5 });
    const charB = makeFighter('B', { hp: 100, rp: 5 });

    const state = createBattleState({ playerA: charA, playerB: charB }, config);
    const seq: readonly CommandType[] = ['AF', 'AW', 'AE', 'D', 'B', 'AF'];
    const planA = buildBattlePlan({
      commands: seq,
      skillPlacements: [],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'a',
    });
    const planB = buildBattlePlan({
      commands: seq,
      skillPlacements: [],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'b',
    });

    const clash = startClashPhase(state, { playerA: planA, playerB: planB });

    const step0 = resolveNextCommand(clash);
    expect(step0.state.fighters.playerA.hp).toBe(100);
    expect(step0.state.fighters.playerB.hp).toBe(100);
    expect(step0.state.fighters.playerA.rp).toBe(0);
    expect(step0.state.fighters.playerB.rp).toBe(0);

    const step1 = resolveNextCommand(step0.state);
    expect(step1.state.fighters.playerA.hp).toBe(70);
    expect(step1.state.fighters.playerB.hp).toBe(70);
  });

  it('allows skill to succeed when only RP decreases inside skill range and no HP damage is taken', () => {
    const config = makeBattleTestConfig();
    // A: AF(0), AF(1) as flame skill (MP 4).
    // Slot 0: AF vs D -> A loses RP (10 -> 6), 0 HP damage, A failed slot 0.
    // Slot 1: AF vs AE -> A wins slot 1 (0 HP damage, >=1 command succeeded) -> Flame SUCCEEDS!
    const charA = makeFighter('A', { hp: 100, mp: 10, ep: 10, rp: 10 });
    const charB = makeFighter('B', { hp: 100, mp: 10, ep: 10, rp: 10 });
    const state = createBattleState({ playerA: charA, playerB: charB }, config);

    const planA = buildBattlePlan({
      commands: ['AF', 'AF', 'AW', 'AE', 'D', 'B'],
      skillPlacements: [{ skillId: 'flame', startSlot: 0 }],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'a',
    });
    const planB = buildBattlePlan({
      commands: ['D', 'AE', 'AW', 'AF', 'AF', 'B'],
      skillPlacements: [],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'b',
    });

    const clash = startClashPhase(state, { playerA: planA, playerB: planB });
    const step0 = resolveNextCommand(clash);
    const step1 = resolveNextCommand(step0.state);

    expect(step1.lastEvent?.fighters.playerA.before.rp).toBe(6);
    expect(step1.lastEvent?.fighters.playerA.triggeredSkill).toBe(true);
    expect(step1.state.fighters.playerA.mp.current).toBe(6);
    expect(step1.state.fighters.playerA.mp.reserved).toBe(0);
  });

  it('stops subsequent commands and releases unexecuted EP and unfinished skill MP when HP reaches 0', () => {
    const config = makeBattleTestConfig();
    const charA = makeFighter('A', { hp: 100, mp: 10, ep: 10, rp: 10 });
    const charB = makeFighter('B', { hp: 15, mp: 10, ep: 10, rp: 10 });
    const state = createBattleState({ playerA: charA, playerB: charB }, config);

    // Slot 0: AF (A) vs AE (B) -> 20 dmg -> B HP reaches 0 on slot 0!
    // A has skill torrent at [2,3] (MP 3) and 5 remaining EP slots [1..5] (EP 5).
    const planA = buildBattlePlan({
      commands: ['AF', 'AF', 'AW', 'AW', 'D', 'B'],
      skillPlacements: [{ skillId: 'torrent', startSlot: 2 }],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'a',
    });
    const planB = buildBattlePlan({
      commands: ['AE', 'AE', 'AF', 'AF', 'D', 'B'],
      skillPlacements: [{ skillId: 'thorn', startSlot: 0 }],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'b',
    });

    const clash = startClashPhase(state, { playerA: planA, playerB: planB });
    const result = resolveAllCommands(clash);

    expect(result.isFinished).toBe(true);
    expect(result.state.phase).toBe('finished');
    expect(result.outcome).toEqual({ status: 'winner', winner: 'playerA' });
    // Stopped immediately after slot 0
    expect(result.events).toHaveLength(1);

    // Player A: slot 0 consumed 1 EP and recovered 1 EP -> current 10; remaining 5 EP & 3 MP released!
    expect(result.state.fighters.playerA.ep).toEqual({
      current: 10,
      reserved: 0,
      available: 10,
    });
    expect(result.state.fighters.playerA.mp).toEqual({
      current: 10,
      reserved: 0,
      available: 10,
    });
    expect(result.lastEvent?.releasedReservationsOnBattleEnd.playerA.length).toBe(6); // 5 EP slots + 1 MP skill
  });

  it('returns undecided (never draw or arbitrary winner) and stops execution when both HP reach 0 simultaneously', () => {
    const config = makeBattleTestConfig();
    // Both start at RP=0, HP=25, same attribute AF vs AF -> raw 20 * 1.5 = 30 -> both drop to 0 HP simultaneously
    const charA = makeFighter('A', { hp: 25, rp: 0 });
    const charB = makeFighter('B', { hp: 25, rp: 0 });
    const state = createBattleState({ playerA: charA, playerB: charB }, config);

    const seq: readonly CommandType[] = ['AF', 'AF', 'AW', 'AW', 'D', 'B'];
    const planA = buildBattlePlan({
      commands: seq,
      skillPlacements: [{ skillId: 'flame', startSlot: 0 }],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'a',
    });
    const planB = buildBattlePlan({
      commands: seq,
      skillPlacements: [{ skillId: 'flame', startSlot: 0 }],
      availableMp: 10,
      availableEp: 10,
      config,
      reservationIdPrefix: 'b',
    });

    const clash = startClashPhase(state, { playerA: planA, playerB: planB });
    const result = resolveAllCommands(clash);

    expect(result.isFinished).toBe(true);
    expect(result.state.phase).toBe('finished');
    expect(result.outcome).toEqual({
      status: 'undecided',
      reason: 'simultaneous_hp_zero',
    });
    expect(result.events).toHaveLength(1);
    expect(result.state.fighters.playerA.hp).toBe(0);
    expect(result.state.fighters.playerB.hp).toBe(0);
    expect(result.state.fighters.playerA.ep.reserved).toBe(0);
    expect(result.state.fighters.playerA.mp.reserved).toBe(0);
    expect(result.state.fighters.playerB.ep.reserved).toBe(0);
    expect(result.state.fighters.playerB.mp.reserved).toBe(0);
  });

  it('rejects battle plans with fewer than requiredCommandSlots (minimum 6)', () => {
    const config = makeBattleTestConfig();
    const charA = makeFighter('A');
    const charB = makeFighter('B');
    const state = createBattleState({ playerA: charA, playerB: charB }, config);

    const shortPlan = buildBattlePlan({
      commands: ['AF', 'AF', 'AW', 'AW', 'D'], // 5 slots < 6
      skillPlacements: [],
      availableMp: 10,
      availableEp: 10,
      config,
    });
    const validPlanB = buildBattlePlan({
      commands: ['AF', 'AF', 'AW', 'AW', 'D', 'B'],
      skillPlacements: [],
      availableMp: 10,
      availableEp: 10,
      config,
    });

    expect(shortPlan.isValid).toBe(false);
    expect(() => startClashPhase(state, { playerA: shortPlan, playerB: validPlanB })).toThrow(
      /Invalid battle plan/,
    );
  });

  it('supports controller multi-round flow and rejects invalid resource reservations on submit', () => {
    const config = makeBattleTestConfig();
    const charA = makeFighter('A', { hp: 200, mp: 10, ep: 6, rp: 10 });
    const charB = makeFighter('B', { hp: 200, mp: 10, ep: 6, rp: 10 });

    let state = initializeBattle({ playerA: charA, playerB: charB }, config);
    state = updateCharacterInStrategy(state, 'playerA', {
      ...charA,
      stats: { ...charA.stats, hp: 220 },
    });
    expect(state.fighters.playerA.hp).toBe(220);

    // Invalid submission: Player A tries to reserve two skills totaling 7 MP when MP=10 is ok,
    // so let's test EP budget exceeded (EP=5 vs 6 commands costing 1 EP each)
    const lowEpChar = { ...charB, stats: { ...charB.stats, ep: 5 } };
    const lowEpState = updateCharacterInStrategy(state, 'playerB', lowEpChar);

    const rejected = submitBattlePlans(lowEpState, {
      playerA: {
        commands: ['AF', 'AF', 'AW', 'AW', 'D', 'B'],
        skillPlacements: [{ skillId: 'flame', startSlot: 0 }],
      },
      playerB: {
        commands: ['AF', 'AF', 'AW', 'AW', 'D', 'B'],
        skillPlacements: [],
      },
    });
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.errors.playerB.some((e) => e.code === 'INSUFFICIENT_EP')).toBe(true);
    }

    // Valid round 1 -> completes -> continues cleanly into round 2 strategy & clash
    const r1Submit = submitBattlePlans(state, {
      playerA: {
        commands: ['D', 'D', 'AW', 'AW', 'AF', 'B'],
        skillPlacements: [],
      },
      playerB: {
        commands: ['D', 'D', 'AW', 'AW', 'AF', 'B'],
        skillPlacements: [],
      },
    });
    // Note: commandPool has D:1, so 2 D's fails pool check; use valid pool sequence:
    expect(r1Submit.ok).toBe(false);

    const validR1 = submitBattlePlans(state, {
      playerA: {
        commands: ['AF', 'AF', 'AW', 'AW', 'D', 'B'],
        skillPlacements: [],
      },
      playerB: {
        commands: ['AF', 'AF', 'AW', 'AW', 'D', 'B'],
        skillPlacements: [],
      },
    });
    expect(validR1.ok).toBe(true);
    if (!validR1.ok) return;

    const r1End = runClashToRoundEnd(validR1.state);
    expect(r1End.state.roundNumber).toBe(2);
    expect(r1End.state.phase).toBe('strategy');
    expect(r1End.state.fighters.playerA.ep).toEqual({
      current: 0,
      reserved: 0,
      available: 0,
    });
  });

  it('8. 成功發動帶有 bonus_damage 效果的招式時，應對對手額外造成對應 HP 傷害', () => {
    const config = createBattleConfig({
      ...makeBattleTestConfig(),
      skills: [
        {
          id: 'flame',
          name: '火焰',
          sequence: ['AF', 'AF'],
          mpCost: 2,
          effects: [{ type: 'bonus_damage', amount: 5 }],
        },
      ],
    });
    const charA = makeFighter('Player A');
    const charB = makeFighter('Player B');
    const state = initializeBattle({ playerA: charA, playerB: charB }, config);

    // A 在 slot 0,1 施放 AF+AF (火焰)；B 在 slot 0,1 出 AE+AE (被火剋制)
    const submitted = submitBattlePlans(state, {
      playerA: {
        commands: ['AF', 'AF', 'AW', 'AW', 'D', 'B'],
        skillPlacements: [{ skillId: 'flame', startSlot: 0 }],
      },
      playerB: {
        commands: ['AE', 'AE', 'AW', 'AW', 'D', 'B'],
        skillPlacements: [],
      },
    });
    expect(submitted.ok).toBe(true);
    if (!submitted.ok) return;

    const s1 = resolveNextCommand(submitted.state);
    const s2 = resolveNextCommand(s1.state);

    // slot 0: B 受 20 指令傷害 (HP 80)
    // slot 1: B 受 20 指令傷害 + 5 招式額外傷害 (HP 80 - 25 = 55)
    expect(s2.state.fighters.playerB.hp).toBe(55);
    expect(s2.events[1].fighters.playerA.triggeredSkill).toBe(true);
    expect(s2.events[1].fighters.playerB.hpDelta).toBe(-25);
    expect(s2.events[1].fighters.playerB.after.hp).toBe(55);
  });

  it('applies elemental attack bonus for attack skills and executes support skills (RP/EP/MP/HP/MindEye)', () => {
    const fighterA = makeFighter('A', {
      hp: 200,
      initialHp: 150,
      mp: 15,
      initialMp: 10,
      ep: 10,
      initialEp: 5,
      rp: 10,
      initialRp: 3,
      generalAtk: 10,
      elementalAtk: { water: 4, fire: 6, earth: 2 },
      insight: 0,
    });
    const fighterB = makeFighter('B', {
      hp: 200,
      initialHp: 200,
      mp: 15,
      initialMp: 15,
      ep: 10,
      initialEp: 5,
      rp: 10,
      initialRp: 10,
      generalAtk: 10,
      elementalAtk: { water: 3, fire: 3, earth: 3 },
    });

    const state = initializeBattle({ playerA: fighterA, playerB: fighterB }, DEFAULT_BATTLE_CONFIG);

    // 測試 1：蒸氣 (AW+AF, 基礎 8 + 水 4 + 火 6 = 18) 與 甘霖 (AW+D, HP +30)
    // 注意：A 在 slot 0,1 出 AW+AF 對抗 B 的 AF+AE (slot 0 水剋火贏，slot 1 火打地輸但受單格傷害會打斷招式 -> 故 B 在 slot 1 出 D 讓 A 無傷發動蒸氣)
    const round1 = submitBattlePlans(state, {
      playerA: {
        commands: ['AW', 'AF', 'AW', 'D', 'B', 'AE'],
        skillPlacements: [
          { skillId: 'steam', startSlot: 0 },
          { skillId: 'rain', startSlot: 2 },
        ],
      },
      playerB: {
        commands: ['AF', 'D', 'AF', 'AE', 'AE', 'AW'],
        skillPlacements: [],
      },
    });
    expect(round1.ok).toBe(true);
    if (!round1.ok) return;

    const r1s1 = resolveNextCommand(round1.state);
    const r1s2 = resolveNextCommand(r1s1.state);
    // slot 1 觸發蒸氣：傷害 = 8 + 4 + 6 = 18，且 slot 0 造成 14 指令傷 (10+4)，B 總共受 32 傷
    expect(r1s2.events[1].fighters.playerA.triggeredSkill).toBe(true);
    expect(r1s2.state.fighters.playerB.hp).toBe(200 - 14 - 18);

    const r1s3 = resolveNextCommand(r1s2.state);
    const r1s4 = resolveNextCommand(r1s3.state);
    // slot 3 A 出 D 成功擋下 AF，無傷發動甘霖：HP 從 150 -> 180
    expect(r1s4.events[3].fighters.playerA.triggeredSkill).toBe(true);
    expect(r1s4.state.fighters.playerA.hp).toBe(180);

    // 繼續到回合結束，測試靜心 EP 不足驗證與心眼狀態
    const r1End = runClashToRoundEnd(r1s4.state);
    expect(r1End.state.phase).toBe('strategy');

    // 靜心 (D+AW) 需要指令 D (1 EP) + 招式 (2 EP) = 3 EP；若只有 2 EP 應被拒絕
    const lowEpPlan = buildBattlePlan({
      commands: ['D', 'AW', 'AF', 'AF', 'AE', 'AE'],
      skillPlacements: [{ skillId: 'serenity', startSlot: 0 }],
      availableMp: 10,
      availableEp: 2,
      config: DEFAULT_BATTLE_CONFIG,
    });
    expect(lowEpPlan.isValid).toBe(false);
    expect(lowEpPlan.validationErrors.some((e) => e.code === 'INSUFFICIENT_EP')).toBe(true);

    // 測試受傷打斷心眼與靜心成功回復 MP
    const round2 = submitBattlePlans(r1End.state, {
      playerA: {
        commands: ['D', 'AW', 'AW', 'AF', 'AE', 'AE'],
        skillPlacements: [{ skillId: 'serenity', startSlot: 0 }],
      },
      playerB: {
        commands: ['AF', 'AF', 'AW', 'AW', 'AE', 'AE'],
        skillPlacements: [],
      },
    });
    expect(round2.ok).toBe(true);
    if (!round2.ok) return;

    const r2s2 = resolveNextCommand(resolveNextCommand(round2.state).state);
    // slot 0 A 的 D 擋下 AF，無傷發動靜心：MP +5 (且消耗指令 EP 1 + 靜心 EP 2)
    expect(r2s2.events[r2s2.events.length - 1].fighters.playerA.triggeredSkill).toBe(true);
    const r2End = runClashToRoundEnd(r2s2.state);
    expect(r2End.state.fighters.playerA.mindEyeActive).toBe(false);

    const round3 = submitBattlePlans(r2End.state, {
      playerA: {
        commands: ['B', 'D', 'AW', 'AF', 'AE', 'AE'],
        skillPlacements: [{ skillId: 'mind_eye', startSlot: 0 }],
      },
      playerB: {
        commands: ['D', 'AF', 'AW', 'AW', 'AE', 'AE'],
        skillPlacements: [],
      },
    });
    expect(round3.ok).toBe(true);
    if (!round3.ok) return;

    const r3End = runClashToRoundEnd(round3.state);
    expect(r3End.state.fighters.playerA.mindEyeActive).toBe(true);

    // 心眼開啟時，即使 insight=0 也能看清敵方下一回合全部行動
    const intelWithMindEye = buildEnemyIntelView(
      {
        planInput: {
          commands: ['AW', 'AF', 'AE', 'D', 'B', 'AW'],
          skillPlacements: [],
        },
        slotRevealOrder: [0, 1, 2, 3, 4, 5],
        poolRevealOrder: ['AW', 'AF', 'AE', 'D', 'B'],
        skillRevealOrder: [],
        statRevealOrder: ['hp'],
      },
      0,
      DEFAULT_BATTLE_CONFIG,
      r3End.state.fighters.playerA.mindEyeActive,
    );
    expect(intelWithMindEye.slots).toEqual(['AW', 'AF', 'AE', 'D', 'B', 'AW']);
  });
});
