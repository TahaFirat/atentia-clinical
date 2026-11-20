import type { TaskSwitchRule, TrialConditionType } from '../types/battery';

const SART_GO_DIGITS = ['1', '2', '4', '5', '6', '7', '8', '9'] as const;
const SART_FONT_SIZES = [48, 60, 72, 88, 104] as const;

const CONGRUENT_DIGITS = ['1', '3', '6', '8'] as const;
const INCONGRUENT_DIGITS = ['2', '4', '7', '9'] as const;

export interface SartSequenceItem {
  trialIndex: number;
  digit: string;
  fontSizePx: number;
  isNoGo: boolean;
  condition: 'SART_GO' | 'SART_NOGO';
  expectedResponse: 'TAP' | 'WITHHOLD';
}

export interface TaskSwitchSequenceItem {
  trialIndex: number;
  digit: string;
  numericValue: number;
  rule: TaskSwitchRule;
  isSwitch: boolean;
  isCongruent: boolean;
  condition: TrialConditionType;
  expectedResponse: 'LEFT' | 'RIGHT';
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export function generateWarmupIsisMs(): number[] {
  return [800, 950, 850];
}

/**
 * Generates a 25-trial Rhythmic SART sequence (88% Go = 22, 12% No-Go = 3):
 * 1. Indices 0..3 strictly Go.
 * 2. Indices 23..24 strictly Go (guarantees Post-Error Slowing measurement after 3rd No-Go).
 * 3. Minimum 4 Go trials between any two No-Go ('3') trials (index diff >= 5).
 * 4. No consecutive duplicate Go digits and no consecutive duplicate font sizes.
 */
export function generateSartSequence(): SartSequenceItem[] {
  const validTriples: Array<[number, number, number]> = [];
  for (let i = 4; i <= 12; i++) {
    for (let j = i + 5; j <= 17; j++) {
      for (let k = j + 5; k <= 22; k++) {
        validTriples.push([i, j, k]);
      }
    }
  }

  const chosenTriple =
    validTriples[Math.floor(Math.random() * validTriples.length)] ?? [5, 12, 19];
  const noGoSet = new Set<number>(chosenTriple);

  const items: SartSequenceItem[] = [];
  let prevDigit = '';
  let prevFont = -1;

  for (let idx = 0; idx < 25; idx++) {
    const isNoGo = noGoSet.has(idx);
    let digit = '3';
    if (!isNoGo) {
      const candidates = SART_GO_DIGITS.filter((d) => d !== prevDigit);
      digit = candidates[Math.floor(Math.random() * candidates.length)] ?? '7';
    }

    const fontCandidates = SART_FONT_SIZES.filter((f) => f !== prevFont);
    const fontSizePx =
      fontCandidates[Math.floor(Math.random() * fontCandidates.length)] ?? 72;

    prevDigit = digit;
    prevFont = fontSizePx;

    items.push({
      trialIndex: idx,
      digit,
      fontSizePx,
      isNoGo,
      condition: isNoGo ? 'SART_NOGO' : 'SART_GO',
      expectedResponse: isNoGo ? 'WITHHOLD' : 'TAP',
    });
  }

  return items;
}

/**
 * Stratified 8-stimulus PVT-B Inter-Stimulus Intervals (1500ms - 4000ms)
 * calibrated so all 8 stimuli + RTs + feedback fit comfortably inside the 25-second block.
 */
export function generatePvtIsiSequenceMs(): number[] {
  const baseStrata = [1550, 1650, 1750, 1900, 2100, 2350, 2650, 3000];
  shuffleInPlace(baseStrata);
  return baseStrata.map((base) => {
    const jitter = Math.round((Math.random() * 2 - 1) * 50);
    return Math.max(1500, Math.min(4000, base + jitter));
  });
}

/**
 * Generates balanced Task-Switching sequence:
 * - 50% REPEAT / 50% SWITCH transitions (max streak <= 3)
 * - 62.5% Incongruent ({2,4,7,9}) / 37.5% Congruent ({1,3,6,8})
 * - Left pad: LOW (<5) | ODD; Right pad: HIGH (>5) | EVEN
 */
export function generateTaskSwitchSequence(totalCount = 33): TaskSwitchSequenceItem[] {
  const transitionCount = Math.max(16, totalCount - 1);
  const half = Math.floor(transitionCount / 2);

  // Build balanced transition vector (true = SWITCH, false = REPEAT) with max run <= 3
  let transitions: boolean[] = [];
  for (let attempt = 0; attempt < 40; attempt++) {
    const pool: boolean[] = [
      ...Array<boolean>(half).fill(true),
      ...Array<boolean>(transitionCount - half).fill(false),
    ];
    shuffleInPlace(pool);

    let maxRun = 1;
    let run = 1;
    for (let i = 1; i < pool.length; i++) {
      if (pool[i] === pool[i - 1]) {
        run += 1;
        if (run > maxRun) maxRun = run;
      } else {
        run = 1;
      }
    }
    transitions = pool;
    if (maxRun <= 3) break;
  }

  // Build congruency pool (~62.5% incongruent, ~37.5% congruent)
  const incongCount = Math.round(totalCount * 0.625);
  const congPool: boolean[] = [
    ...Array<boolean>(totalCount - incongCount).fill(true), // true = congruent
    ...Array<boolean>(incongCount).fill(false), // false = incongruent
  ];
  shuffleInPlace(congPool);

  let currentRule: TaskSwitchRule = Math.random() < 0.5 ? 'MAGNITUDE' : 'PARITY';
  let prevDigit = '';
  const result: TaskSwitchSequenceItem[] = [];

  for (let i = 0; i < totalCount; i++) {
    const isSwitch = i === 0 ? false : Boolean(transitions[i - 1]);
    if (i > 0 && isSwitch) {
      currentRule = currentRule === 'MAGNITUDE' ? 'PARITY' : 'MAGNITUDE';
    }

    const isCongruent = congPool[i] ?? false;
    const sourceDigits = isCongruent ? CONGRUENT_DIGITS : INCONGRUENT_DIGITS;
    const filtered = sourceDigits.filter((d) => d !== prevDigit);
    const digit = filtered[Math.floor(Math.random() * filtered.length)] ?? sourceDigits[0]!;
    prevDigit = digit;

    const numericValue = Number(digit);
    let expectedResponse: 'LEFT' | 'RIGHT';
    if (currentRule === 'MAGNITUDE') {
      expectedResponse = numericValue < 5 ? 'LEFT' : 'RIGHT';
    } else {
      expectedResponse = numericValue % 2 !== 0 ? 'LEFT' : 'RIGHT';
    }

    let condition: TrialConditionType;
    if (i === 0 || !isSwitch) {
      condition = isCongruent ? 'SWITCH_REPEAT_CONGRUENT' : 'SWITCH_REPEAT_INCONGRUENT';
    } else {
      condition = isCongruent ? 'SWITCH_CHANGE_CONGRUENT' : 'SWITCH_CHANGE_INCONGRUENT';
    }

    result.push({
      trialIndex: i,
      digit,
      numericValue,
      rule: currentRule,
      isSwitch,
      isCongruent,
      condition,
      expectedResponse,
    });
  }

  return result;
}
