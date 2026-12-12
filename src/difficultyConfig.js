/**
 * Difficulty calibration table for Number Crush across all 11 canonical
 * Cognotik difficulty levels (`grade-3`..`grade-10` [Normal], `hard`,
 * `very-hard`, `insane`).
 *
 * Anchor: `grade-10` (Normal) matches Number Crush's exact original defaults:
 *   cols=8, rows=9, valMin=1, valMax=9, rule='sumEquals', target=10,
 *   minSelection=2, maxSelection=4, straightLine=false, suppressZero=false,
 *   comboWindowMs=2600, showRunningTotal=true, showTargetHint=false.
 */

import { describeDifficulty, interpolateDifficulty, pickDifficultyTier } from './difficultySync.js';

const PRESET_TIERS = Object.freeze({
  'grade-3': Object.freeze({
    cols: 6,
    rows: 6,
    valMin: 1,
    valMax: 5,
    target: 6,
    minSelection: 2,
    maxSelection: 5,
    straightLine: false,
    suppressZero: false,
    showRunningTotal: true,
    showTargetHint: true,
  }),
  'grade-4': Object.freeze({
    cols: 6,
    rows: 7,
    valMin: 1,
    valMax: 6,
    target: 8,
    minSelection: 2,
    maxSelection: 5,
    straightLine: false,
    suppressZero: false,
    showRunningTotal: true,
    showTargetHint: true,
  }),
  'grade-5': Object.freeze({
    cols: 7,
    rows: 7,
    valMin: 1,
    valMax: 7,
    target: 9,
    minSelection: 2,
    maxSelection: 5,
    straightLine: false,
    suppressZero: false,
    showRunningTotal: true,
    showTargetHint: true,
  }),
  'grade-6': Object.freeze({
    cols: 7,
    rows: 8,
    valMin: 1,
    valMax: 8,
    target: 10,
    minSelection: 2,
    maxSelection: 4,
    straightLine: false,
    suppressZero: false,
    showRunningTotal: true,
    showTargetHint: false,
  }),
  'grade-7': Object.freeze({
    cols: 7,
    rows: 8,
    valMin: 1,
    valMax: 9,
    target: 10,
    minSelection: 2,
    maxSelection: 4,
    straightLine: false,
    suppressZero: false,
    showRunningTotal: true,
    showTargetHint: false,
  }),
  'grade-8': Object.freeze({
    cols: 8,
    rows: 8,
    valMin: 1,
    valMax: 9,
    target: 10,
    minSelection: 2,
    maxSelection: 4,
    straightLine: false,
    suppressZero: false,
    showRunningTotal: true,
    showTargetHint: false,
  }),
  'grade-9': Object.freeze({
    cols: 8,
    rows: 9,
    valMin: 1,
    valMax: 9,
    target: 10,
    minSelection: 2,
    maxSelection: 4,
    straightLine: false,
    suppressZero: false,
    showRunningTotal: true,
    showTargetHint: false,
  }),
  'grade-10': Object.freeze({
    cols: 8,
    rows: 9,
    valMin: 1,
    valMax: 9,
    target: 10,
    minSelection: 2,
    maxSelection: 4,
    straightLine: false,
    suppressZero: false,
    showRunningTotal: true,
    showTargetHint: false,
  }),
  hard: Object.freeze({
    cols: 8,
    rows: 9,
    valMin: 1,
    valMax: 9,
    target: 12,
    minSelection: 2,
    maxSelection: 4,
    straightLine: false,
    suppressZero: false,
    showRunningTotal: true,
    showTargetHint: false,
  }),
  'very-hard': Object.freeze({
    cols: 8,
    rows: 9,
    valMin: -2,
    valMax: 9,
    target: 14,
    minSelection: 3,
    maxSelection: 5,
    straightLine: false,
    suppressZero: true,
    showRunningTotal: true,
    showTargetHint: false,
  }),
  insane: Object.freeze({
    cols: 9,
    rows: 10,
    valMin: -3,
    valMax: 9,
    target: 16,
    minSelection: 3,
    maxSelection: 5,
    straightLine: true,
    suppressZero: true,
    showRunningTotal: false,
    showTargetHint: false,
  }),
});

/**
 * Resolve the calibrated Number Crush gameplay config for any canonical
 * difficulty ID, alias, or rank (`3`..`13`).
 */
export function getDifficultyConfig(levelOrId) {
  const info = describeDifficulty(levelOrId);
  const tier = pickDifficultyTier(PRESET_TIERS, info.id);
  const rawComboMs = interpolateDifficulty(5700, 2600, 1500, info.id);
  const comboWindowMs = Math.round(rawComboMs / 50) * 50;

  return {
    id: info.id,
    label: info.label,
    shortLabel: info.shortLabel,
    rank: info.rank,
    rule: 'sumEquals',
    ...tier,
    comboWindowMs,
  };
}
