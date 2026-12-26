// Entry point: bootstrap the game onto the canvas from the welcome/config menu.

import { Game } from './game/Game.js';
import { makeRule, RULE_REGISTRY } from './rules/rules/index.js';
import { initThemePicker } from './color/palette.js';
import { AudioManager } from './audio/audioManager.js';
import { createUrlSettings, parsers } from './urlSettings.js';
import { createSeededRng } from './model/rng.js';
import { initMultiplayer } from './multiplayer.js';
import { createDifficultySync, DEFAULT_DIFFICULTY, normalizeDifficulty } from './difficultySync.js';
import { getDifficultyConfig } from './difficultyConfig.js';

const BEST_STORAGE_KEY = 'cognotik:number-crush:best';

const canvas = document.getElementById('board');
const form = document.getElementById('config-form');
const menu = document.getElementById('config-menu');
const gameArea = document.getElementById('game-area');
const restartBtn = document.getElementById('restart-btn');
const newBoardBtn = document.getElementById('btn-new-board');
const startBtn = document.getElementById('btn-start-game');
const difficultySelect = document.getElementById('cfg-difficulty');
const difficultyBadge = document.getElementById('difficulty-badge');
const ruleSelect = document.getElementById('cfg-rule');
const targetField = document.getElementById('cfg-target-field');
const targetInput = document.getElementById('cfg-target');
const themeList = document.getElementById('theme-list');
const themeDropdown = document.querySelector('.theme-dropdown');
const tartletPlayer = document.getElementById('soundtrack-player');
const muteBtn = document.getElementById('btn-mute');
const audioDrawerBtn = document.getElementById('btn-audio-drawer');
const audioDrawer = document.getElementById('audio-drawer');
const pauseBtn = document.getElementById('btn-pause');
const helpBtn = document.getElementById('btn-help');
const welcomeHelpBtn = document.getElementById('btn-welcome-help');

// Classic Mode UI elements
const modeSignatureBtn = document.getElementById('btn-mode-signature');
const modeClassicBtn = document.getElementById('btn-mode-classic');
const modeSubtitle = document.getElementById('mode-subtitle');
const classicBadge = document.getElementById('classic-badge');
const welcomeBestVal = document.getElementById('welcome-best-val');
const bestScoreEl = document.getElementById('best-score');

// Modals
const pauseModal = document.getElementById('pause-modal');
const pauseSummary = document.getElementById('pause-summary');
const resumeBtn = document.getElementById('btn-resume');
const pauseRestartBtn = document.getElementById('btn-pause-restart');
const pauseMenuBtn = document.getElementById('btn-pause-menu');

const helpModal = document.getElementById('help-modal');
const helpCloseBtn = document.getElementById('btn-help-close');
const helpOkBtn = document.getElementById('btn-help-ok');

let game = null;
let gameStartedAt = 0;
let isClassicMode = false;
let activeDifficulty = getDifficultyConfig(DEFAULT_DIFFICULTY);
let lastFocusBeforeModal = null;
let pausedByHelp = false;
let mp = { isActive: () => false, leave: () => {} };

// ---- High Score Persistence (isolated between Signature and Classic modes) ----
function loadBestScores() {
  try {
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return { signature: 0, classic: 0 };
    const parsed = JSON.parse(raw);
    return {
      signature: Number.isFinite(parsed?.signature) ? Math.max(0, parsed.signature) : 0,
      classic: Number.isFinite(parsed?.classic) ? Math.max(0, parsed.classic) : 0,
    };
  } catch {
    return { signature: 0, classic: 0 };
  }
}

function saveBestScores(scores) {
  try {
    window.localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(scores));
  } catch {
    /* ignore storage quota / privacy errors */
  }
}

function getBestScore(classic) {
  const scores = loadBestScores();
  return classic ? scores.classic : scores.signature;
}

function recordScore(classic, score) {
  const scores = loadBestScores();
  const bucket = classic ? 'classic' : 'signature';
  if (score > scores[bucket]) {
    scores[bucket] = score;
    saveBestScores(scores);
  }
  return scores[bucket];
}

function syncBestDisplays() {
  const best = getBestScore(isClassicMode);
  if (welcomeBestVal) welcomeBestVal.textContent = String(best);
  if (bestScoreEl) bestScoreEl.textContent = String(best);
}

// ---- Audio & Theme Setup ----
function syncMuteButton(muted) {
  if (!muteBtn) return;
  muteBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
  muteBtn.setAttribute('aria-pressed', String(Boolean(muted)));
}

const audio = new AudioManager(tartletPlayer, {
  onAudioChange: (prefs) => syncMuteButton(prefs.muted),
});
syncMuteButton(audio.muted);
audio.loadSoundtrack('./audio/soundtrack.tartlet');
window.__numberCrushAudio = audio;

initThemePicker({
  listEl: themeList,
  dropdownEl: themeDropdown,
  onSelect: (_themeId, meta) => {
    if (meta?.source === 'game') {
      audio.sfx.playUiClick();
    }
    if (game) game._draw();
  },
});

async function toggleMuteAction() {
  const muted = audio.toggleMute();
  if (!muted) {
    if (!audio.unlocked) {
      await audio.unlockAndStartMusic();
    }
    audio.sfx.playUiClick();
  }
}

muteBtn?.addEventListener('click', toggleMuteAction);

audioDrawerBtn?.addEventListener('click', () => {
  const open = !audioDrawer.hidden;
  audioDrawer.hidden = open;
  audioDrawerBtn.setAttribute('aria-expanded', String(!open));
  audio.sfx.playUiClick();
});

canvas?.addEventListener('pointerdown', () => {
  if (!audio.unlocked) {
    audio.unlockAndStartMusic();
  }
});

// ---- Rules & URL Settings ----
const RULE_IDS = Object.keys(RULE_REGISTRY);
for (const [id, meta] of Object.entries(RULE_REGISTRY)) {
  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = meta.label;
  ruleSelect.appendChild(opt);
}

const urlSettings = createUrlSettings({
  schema: {
    difficulty: {
      default: DEFAULT_DIFFICULTY,
      parse: (raw) => normalizeDifficulty(raw),
      serialize: (v) => (v === DEFAULT_DIFFICULTY ? null : v),
    },
    classic: {
      default: false,
      parse: parsers.bool,
      serialize: (v) => (v ? '1' : null),
    },
    rule: {
      default: 'sumEquals',
      parse: parsers.enumOf(RULE_IDS, 'sumEquals'),
    },
    target: {
      default: 10,
      parse: parsers.int(2, 20, 10),
    },
    cols: {
      default: 8,
      parse: parsers.int(2, 16, 8),
    },
    rows: {
      default: 9,
      parse: parsers.int(2, 16, 9),
    },
    size: {
      default: 30,
      parse: parsers.int(12, 48, 30),
    },
    valMin: {
      key: 'min',
      default: 1,
      parse: parsers.int(-9, 1, 1),
    },
    valMax: {
      key: 'max',
      default: 9,
      parse: parsers.int(1, 9, 9),
    },
    minSelection: {
      key: 'minSel',
      default: 2,
      parse: parsers.int(1, 16, 2),
    },
    maxSelection: {
      key: 'maxSel',
      default: 4,
      parse: parsers.int(1, 16, 4),
    },
    straightLine: {
      key: 'straight',
      default: false,
      parse: parsers.bool,
      serialize: (v) => (v ? '1' : null),
    },
    suppressZero: {
      key: 'noZero',
      default: false,
      parse: parsers.bool,
      serialize: (v) => (v ? '1' : null),
    },
  },
});

function syncTargetVisibility() {
  if (isClassicMode) {
    targetField.style.display = '';
    if (targetInput.value === '') targetInput.value = '10';
    return;
  }
  const meta = RULE_REGISTRY[ruleSelect.value];
  if (meta && meta.usesTarget) {
    targetField.style.display = '';
    if (
      meta.defaultTarget !== null &&
      meta.defaultTarget !== undefined &&
      targetInput.value === ''
    ) {
      targetInput.value = String(meta.defaultTarget);
    }
  } else {
    targetField.style.display = 'none';
  }
}

function setClassicMode(classic, { syncUrl = true } = {}) {
  isClassicMode = Boolean(classic);
  menu?.classList.toggle('classic-mode', isClassicMode);
  modeSignatureBtn?.classList.toggle('active', !isClassicMode);
  modeSignatureBtn?.setAttribute('aria-pressed', String(!isClassicMode));
  modeClassicBtn?.classList.toggle('active', isClassicMode);
  modeClassicBtn?.setAttribute('aria-pressed', String(isClassicMode));

  if (modeSubtitle) {
    modeSubtitle.textContent = isClassicMode
      ? 'Orthogonal square grid · 4-way neighbors · Classic Sum to target'
      : 'Honeycomb hex grid · 6 neighbors · 10 math rules';
  }
  if (classicBadge) {
    classicBadge.hidden = !isClassicMode;
  }

  if (isClassicMode) {
    ruleSelect.value = 'sumEquals';
  }
  syncTargetVisibility();
  syncBestDisplays();
  if (syncUrl) syncUrlFromForm();
}

function readFormState() {
  const num = (id, fallback) => {
    const v = Number(document.getElementById(id).value);
    return Number.isFinite(v) ? v : fallback;
  };

  const cols = Math.max(2, Math.min(16, num('cfg-cols', activeDifficulty.cols)));
  const rows = Math.max(2, Math.min(16, num('cfg-rows', activeDifficulty.rows)));
  const size = Math.max(12, Math.min(48, num('cfg-size', 30)));
  const valMin = isClassicMode
    ? 1
    : Math.max(-9, Math.min(1, num('cfg-val-min', activeDifficulty.valMin)));
  const valMax = isClassicMode
    ? Math.max(1, Math.min(9, activeDifficulty.valMax))
    : Math.max(1, Math.min(9, Math.max(valMin, num('cfg-val-max', activeDifficulty.valMax))));
  const minSelection = Math.max(1, Math.min(16, num('cfg-min-sel', activeDifficulty.minSelection)));
  const maxSelection = Math.max(
    minSelection,
    Math.min(16, num('cfg-max-sel', activeDifficulty.maxSelection))
  );
  const rule = isClassicMode
    ? 'sumEquals'
    : RULE_REGISTRY[ruleSelect.value]
      ? ruleSelect.value
      : 'sumEquals';
  const meta = RULE_REGISTRY[rule];
  const fallbackTarget =
    rule === 'sumEquals' ? activeDifficulty.target : (meta?.defaultTarget ?? 10);
  const target = Math.max(2, Math.min(20, num('cfg-target', fallbackTarget)));
  const straightLine = isClassicMode
    ? false
    : (document.getElementById('cfg-straight-line')?.checked ?? false);
  const suppressZero = isClassicMode
    ? false
    : (document.getElementById('cfg-suppress-zero')?.checked ?? false);

  return {
    difficulty: activeDifficulty.id,
    classic: isClassicMode,
    rule,
    target,
    cols,
    rows,
    size,
    valMin,
    valMax,
    minSelection,
    maxSelection,
    straightLine,
    suppressZero,
  };
}

function applyStateToForm(state, { useRuleDefaultTarget = false } = {}) {
  ruleSelect.value = RULE_REGISTRY[state.rule] ? state.rule : 'sumEquals';
  const meta = RULE_REGISTRY[ruleSelect.value];
  const targetVal =
    useRuleDefaultTarget &&
    meta?.usesTarget &&
    meta.defaultTarget !== null &&
    meta.defaultTarget !== undefined
      ? meta.defaultTarget
      : state.target;
  targetInput.value = String(targetVal);

  const valMin = state.valMin;
  const valMax = Math.max(valMin, state.valMax);
  const minSel = state.minSelection;
  const maxSel = Math.max(minSel, state.maxSelection);

  document.getElementById('cfg-cols').value = String(state.cols);
  document.getElementById('cfg-rows').value = String(state.rows);
  document.getElementById('cfg-size').value = String(state.size);
  document.getElementById('cfg-val-min').value = String(valMin);
  document.getElementById('cfg-val-max').value = String(valMax);
  document.getElementById('cfg-min-sel').value = String(minSel);
  document.getElementById('cfg-max-sel').value = String(maxSel);
  document.getElementById('cfg-straight-line').checked = Boolean(state.straightLine);
  document.getElementById('cfg-suppress-zero').checked = Boolean(state.suppressZero);

  setClassicMode(Boolean(state.classic), { syncUrl: false });
}

function syncUrlFromForm() {
  const state = readFormState();
  const meta = RULE_REGISTRY[state.rule];
  const isDefaultDiff = activeDifficulty.id === DEFAULT_DIFFICULTY;
  const omitIfPreset = (val, presetVal) => (!isDefaultDiff && val === presetVal ? null : val);
  const rawTarget = meta?.usesTarget || state.classic ? state.target : null;
  const targetForUrl =
    rawTarget !== null && (state.rule === 'sumEquals' || state.classic)
      ? omitIfPreset(rawTarget, activeDifficulty.target)
      : rawTarget;

  urlSettings.write({
    difficulty: activeDifficulty.id,
    classic: state.classic,
    rule: state.rule,
    target: targetForUrl,
    cols: omitIfPreset(state.cols, activeDifficulty.cols),
    rows: omitIfPreset(state.rows, activeDifficulty.rows),
    size: state.size,
    valMin: omitIfPreset(state.valMin, activeDifficulty.valMin),
    valMax: omitIfPreset(state.valMax, activeDifficulty.valMax),
    minSelection: omitIfPreset(state.minSelection, activeDifficulty.minSelection),
    maxSelection: omitIfPreset(state.maxSelection, activeDifficulty.maxSelection),
    straightLine: omitIfPreset(state.straightLine, activeDifficulty.straightLine),
    suppressZero: omitIfPreset(state.suppressZero, activeDifficulty.suppressZero),
  });
}

function syncDifficultyBadge(info) {
  if (!difficultyBadge) return;
  difficultyBadge.textContent = info.shortLabel;
  difficultyBadge.title = info.label;
  difficultyBadge.setAttribute('aria-label', `Difficulty: ${info.label}`);
}

function applyDifficultyToForm(cfg) {
  document.getElementById('cfg-cols').value = String(cfg.cols);
  document.getElementById('cfg-rows').value = String(cfg.rows);
  document.getElementById('cfg-val-min').value = String(cfg.valMin);
  document.getElementById('cfg-val-max').value = String(cfg.valMax);
  document.getElementById('cfg-min-sel').value = String(cfg.minSelection);
  document.getElementById('cfg-max-sel').value = String(cfg.maxSelection);
  document.getElementById('cfg-straight-line').checked = Boolean(cfg.straightLine);
  document.getElementById('cfg-suppress-zero').checked = Boolean(cfg.suppressZero);
  if (isClassicMode || ruleSelect.value === 'sumEquals') {
    targetInput.value = String(cfg.target);
  }
  syncTargetVisibility();
}

function buildHydratedState(urlState, params, diffCfg) {
  const classic = params.has('classic')
    ? urlState.classic
    : params.get('mode') === 'classic' || false;
  const rule = params.has('rule') ? urlState.rule : diffCfg.rule;
  return {
    classic,
    rule,
    target: params.has('target') ? urlState.target : diffCfg.target,
    cols: params.has('cols') ? urlState.cols : diffCfg.cols,
    rows: params.has('rows') ? urlState.rows : diffCfg.rows,
    size: urlState.size,
    valMin: params.has('min') ? urlState.valMin : diffCfg.valMin,
    valMax: params.has('max') ? urlState.valMax : diffCfg.valMax,
    minSelection: params.has('minSel') ? urlState.minSelection : diffCfg.minSelection,
    maxSelection: params.has('maxSel') ? urlState.maxSelection : diffCfg.maxSelection,
    straightLine: params.has('straight') ? urlState.straightLine : diffCfg.straightLine,
    suppressZero: params.has('noZero') ? urlState.suppressZero : diffCfg.suppressZero,
  };
}

let bootHydrated = false;
const difficultySync = createDifficultySync({
  onApply(info, { source }) {
    const cfg = getDifficultyConfig(info.id);
    activeDifficulty = cfg;
    if (difficultySelect) difficultySelect.value = info.id;
    syncDifficultyBadge(info);

    if (!bootHydrated || source === 'boot' || source === 'url') {
      return;
    }

    applyDifficultyToForm(cfg);
    syncUrlFromForm();

    if (isPlaying() && !mp.isActive()) {
      game.applyDifficultyPacing(cfg);
      if (source === 'bar' || source === 'storage') {
        if (game.score.score === 0) {
          startGame();
        } else {
          game._showIndicator(`Difficulty: ${info.label} — New Board applies grid`, '');
        }
      }
    }
  },
});

difficultySync.populateSelect(difficultySelect);
syncDifficultyBadge(difficultySync.getInfo());
window.__numberCrushDifficulty = difficultySync;

// Hydrate initial form values from calibrated difficulty + URL query overrides (supporting ?mode=classic alias).
const bootParams = new URLSearchParams(window.location.search);
const initialUrlState = urlSettings.read();
const hydratedInitial = buildHydratedState(initialUrlState, bootParams, activeDifficulty);
applyStateToForm(hydratedInitial, {
  useRuleDefaultTarget:
    bootParams.has('rule') && !bootParams.has('target') && hydratedInitial.rule !== 'sumEquals',
});
bootHydrated = true;
if (bootParams.get('mode') === 'classic' && !bootParams.has('classic')) {
  syncUrlFromForm();
}

urlSettings.onNavigate((next) => {
  const params = new URLSearchParams(window.location.search);
  const urlDiff = params.get('difficulty') || params.get('diff');
  const nextDiffId = urlDiff ? normalizeDifficulty(urlDiff) : DEFAULT_DIFFICULTY;
  if (nextDiffId !== difficultySync.get()) {
    activeDifficulty = getDifficultyConfig(nextDiffId);
    if (difficultySelect) difficultySelect.value = activeDifficulty.id;
    syncDifficultyBadge(activeDifficulty);
  }
  const hydrated = buildHydratedState(next, params, activeDifficulty);
  applyStateToForm(hydrated, {
    useRuleDefaultTarget:
      params.has('rule') && !params.has('target') && hydrated.rule !== 'sumEquals',
  });
});

difficultySelect?.addEventListener('change', () => {
  audio.sfx.playUiClick();
  difficultySync.set(difficultySelect.value);
});

modeSignatureBtn?.addEventListener('click', () => {
  if (!isClassicMode) return;
  audio.sfx.playUiClick();
  setClassicMode(false);
});

modeClassicBtn?.addEventListener('click', () => {
  if (isClassicMode) return;
  audio.sfx.playUiClick();
  setClassicMode(true);
});

ruleSelect.addEventListener('change', () => {
  const meta = RULE_REGISTRY[ruleSelect.value];
  if (ruleSelect.value === 'sumEquals') {
    targetInput.value = String(activeDifficulty.target);
  } else if (
    meta &&
    meta.usesTarget &&
    meta.defaultTarget !== null &&
    meta.defaultTarget !== undefined
  ) {
    targetInput.value = String(meta.defaultTarget);
  }
  syncTargetVisibility();
  syncUrlFromForm();
});

form.addEventListener('change', (e) => {
  if (e.target === ruleSelect || e.target === difficultySelect) return;
  syncUrlFromForm();
});

// ---- Gameplay Lifecycle ----
function isPlaying() {
  return Boolean(game && gameArea && gameArea.style.display !== 'none');
}

function readConfig() {
  const state = readFormState();
  return {
    difficulty: activeDifficulty.id,
    classic: state.classic,
    topology: state.classic ? 'square' : 'hex',
    cols: state.cols,
    rows: state.rows,
    size: state.size,
    valueRange: [state.valMin, state.valMax],
    rule: makeRule(state.rule, state.target),
    minSelection: state.minSelection,
    maxSelection: state.maxSelection,
    straightLine: state.straightLine,
    suppressZero: state.suppressZero,
    comboWindowMs: activeDifficulty.comboWindowMs,
    showRunningTotal: activeDifficulty.showRunningTotal,
    showTargetHint: activeDifficulty.showTargetHint,
  };
}

function startGame() {
  if (game) game.destroy();
  if (pauseModal) pauseModal.hidden = true;
  syncUrlFromForm();
  syncBestDisplays();
  if (classicBadge) classicBadge.hidden = !isClassicMode;
  if (pauseBtn) pauseBtn.hidden = false;
  if (newBoardBtn) newBoardBtn.hidden = false;
  const config = readConfig();
  const urlSeed = new URLSearchParams(window.location.search).get('seed');
  gameStartedAt = Date.now();
  game = new Game(canvas, {
    ...config,
    ...(urlSeed ? { rng: createSeededRng(urlSeed) } : {}),
    audio,
    onScoreChange: (newScore) => {
      const best = recordScore(isClassicMode, newScore);
      if (bestScoreEl) bestScoreEl.textContent = String(best);
      if (welcomeBestVal) welcomeBestVal.textContent = String(best);
    },
  });
  window.__numberCrush = game;
}

function launchSeededGame({ seed, onClear } = {}) {
  menu.style.display = 'none';
  gameArea.style.display = '';
  if (game) game.destroy();
  if (pauseModal) pauseModal.hidden = true;
  syncBestDisplays();
  if (classicBadge) classicBadge.hidden = !isClassicMode;
  if (pauseBtn) pauseBtn.hidden = true;
  if (newBoardBtn) newBoardBtn.hidden = true;
  const config = readConfig();
  game = new Game(canvas, {
    ...config,
    rng: createSeededRng(seed),
    multiplayer: true,
    onClear,
    audio,
  });
  window.__numberCrush = game;
}

function launchGame() {
  menu.style.display = 'none';
  gameArea.style.display = '';
  startGame();
}

function returnToMenu() {
  if (pauseModal) pauseModal.hidden = true;
  if (pauseBtn) pauseBtn.hidden = true;
  if (newBoardBtn) newBoardBtn.hidden = false;
  if (restartBtn) restartBtn.textContent = '⟲ CHANGE SETTINGS';
  gameArea.style.display = 'none';
  menu.style.display = '';
  if (game) {
    game.destroy();
    game = null;
  }
  syncBestDisplays();
  startBtn?.focus();
}

function pauseGame() {
  if (mp.isActive() || !isPlaying() || game.isPaused()) return;
  game.pause();
  if (pauseSummary) {
    const modeLabel = isClassicMode ? 'Classic Square' : 'Signature Hex';
    pauseSummary.textContent = `${modeLabel} · ${activeDifficulty.label} · ${game.rules.description}`;
  }
  if (pauseModal) {
    lastFocusBeforeModal = document.activeElement;
    pauseModal.hidden = false;
    resumeBtn?.focus();
  }
}

function resumeGame() {
  if (!isPlaying()) return;
  if (pauseModal) pauseModal.hidden = true;
  game.resume();
  if (lastFocusBeforeModal && typeof lastFocusBeforeModal.focus === 'function') {
    lastFocusBeforeModal.focus();
  }
  lastFocusBeforeModal = null;
}

function togglePause() {
  if (mp.isActive() || !isPlaying()) return;
  if (game.isPaused()) resumeGame();
  else pauseGame();
}

// ---- Help Modal ----
function openHelp() {
  if (!helpModal || !helpModal.hidden) return;
  lastFocusBeforeModal = document.activeElement;
  if (!mp.isActive() && isPlaying() && !game.isPaused()) {
    game.pause();
    pausedByHelp = true;
  } else {
    pausedByHelp = false;
  }
  helpModal.hidden = false;
  helpCloseBtn?.focus();
}

function closeHelp() {
  if (!helpModal || helpModal.hidden) return;
  helpModal.hidden = true;
  if (pausedByHelp && isPlaying() && pauseModal?.hidden) {
    game.resume();
  }
  pausedByHelp = false;
  if (lastFocusBeforeModal && typeof lastFocusBeforeModal.focus === 'function') {
    lastFocusBeforeModal.focus();
  }
  lastFocusBeforeModal = null;
}

function toggleHelp() {
  if (helpModal?.hidden) openHelp();
  else closeHelp();
}

// ---- Button Listeners ----
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  await audio.unlockAndStartMusic();
  audio.sfx.playUiClick();
  launchGame();
});

restartBtn?.addEventListener('click', () => {
  audio.sfx.playUiClick();
  if (mp.isActive()) {
    mp.leave();
  }
  returnToMenu();
});

newBoardBtn?.addEventListener('click', () => {
  if (mp.isActive()) return;
  audio.sfx.playUiClick();
  startGame();
});

pauseBtn?.addEventListener('click', () => {
  audio.sfx.playUiClick();
  togglePause();
});

resumeBtn?.addEventListener('click', () => {
  audio.sfx.playUiClick();
  resumeGame();
});

pauseRestartBtn?.addEventListener('click', () => {
  audio.sfx.playUiClick();
  startGame();
});

pauseMenuBtn?.addEventListener('click', () => {
  audio.sfx.playUiClick();
  returnToMenu();
});

pauseModal?.addEventListener('click', (e) => {
  if (e.target === pauseModal) resumeGame();
});

helpBtn?.addEventListener('click', () => {
  audio.sfx.playUiClick();
  toggleHelp();
});

welcomeHelpBtn?.addEventListener('click', () => {
  audio.sfx.playUiClick();
  openHelp();
});

helpCloseBtn?.addEventListener('click', () => {
  audio.sfx.playUiClick();
  closeHelp();
});

helpOkBtn?.addEventListener('click', () => {
  audio.sfx.playUiClick();
  closeHelp();
});

helpModal?.addEventListener('click', (e) => {
  if (e.target === helpModal) closeHelp();
});

// ---- Background Tab Auto-Pause ----
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !mp.isActive() && isPlaying() && !game.isPaused()) {
    pauseGame();
  }
});

// ---- Canonical Keyboard Shortcuts ----
function isEditableFocused() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

window.addEventListener('keydown', (e) => {
  // Never swallow browser shortcuts or <cognotik-game-bar> Alt+G.
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === 'Escape') {
    if (helpModal && !helpModal.hidden) {
      e.preventDefault();
      closeHelp();
      return;
    }
    if (pauseModal && !pauseModal.hidden) {
      e.preventDefault();
      resumeGame();
      return;
    }
    if (themeDropdown?.open) {
      e.preventDefault();
      themeDropdown.open = false;
      return;
    }
    if (audioDrawer && !audioDrawer.hidden) {
      e.preventDefault();
      audioDrawer.hidden = true;
      audioDrawerBtn?.setAttribute('aria-expanded', 'false');
      return;
    }
    if (isEditableFocused()) {
      document.activeElement?.blur();
      return;
    }
    if (isPlaying()) {
      e.preventDefault();
      if (!game.selection.isEmpty()) {
        game.cancelSelection();
      } else {
        togglePause();
      }
    }
    return;
  }

  if (isEditableFocused()) return;

  if (e.key === '?' || e.key === 'F1') {
    e.preventDefault();
    toggleHelp();
    return;
  }

  if (e.key === 'm' || e.key === 'M') {
    e.preventDefault();
    toggleMuteAction();
    return;
  }

  if ((e.key === 'p' || e.key === 'P') && !mp.isActive() && isPlaying() && helpModal?.hidden) {
    e.preventDefault();
    togglePause();
    return;
  }

  if (
    (e.key === 'r' || e.key === 'R') &&
    !mp.isActive() &&
    isPlaying() &&
    helpModal?.hidden &&
    pauseModal?.hidden
  ) {
    e.preventDefault();
    startGame();
    return;
  }

  if (
    (e.key === 'Enter' || e.key === ' ') &&
    menu &&
    menu.style.display !== 'none' &&
    helpModal?.hidden &&
    document.activeElement === document.body
  ) {
    e.preventDefault();
    form.requestSubmit();
  }
});

// ---- Multiplayer Registration ----
mp = initMultiplayer({
  applyStateToForm,
  launchSeededGame,
  getGame: () => game,
  readFormState,
  returnToMenu,
  audio,
  onActiveChange: (isMpActive) => {
    if (pauseBtn) pauseBtn.hidden = isMpActive || !isPlaying();
    if (newBoardBtn) newBoardBtn.hidden = isMpActive;
    if (restartBtn) {
      restartBtn.textContent = isMpActive ? '⟲ LEAVE ROOM' : '⟲ CHANGE SETTINGS';
    }
  },
});

// ---- Initial Boot: Autostart or Focus Primary CTA ----
// When ?room= is present, CognotikMultiplayer auto-joins and calls applyRoomConfig.
const shouldAutostart =
  !bootParams.has('room') &&
  (bootParams.get('autostart') === '1' || bootParams.get('autostart') === 'true');

if (shouldAutostart) {
  launchGame();
} else if (!bootParams.has('room')) {
  startBtn?.focus();
}

// Standardized read-only playtest observation adapter (visible state only; no cheating)
window.__cognotikPlaytest = Object.freeze({
  version: 1,
  gameId: 'number-crush',
  getConfig() {
    const state = readFormState();
    const diffId = activeDifficulty.id || difficultySync.get();
    const params = new URLSearchParams();
    if (diffId && diffId !== DEFAULT_DIFFICULTY) params.set('difficulty', diffId);
    if (state.classic) params.set('classic', '1');
    const seed = new URLSearchParams(window.location.search).get('seed');
    if (seed) params.set('seed', seed);
    const qs = params.toString();
    return {
      difficultyId: diffId,
      levelOrMode: state.classic ? 'classic' : 'hex',
      seed: seed || undefined,
      params: {
        cols: state.cols,
        rows: state.rows,
        valMin: state.valMin,
        valMax: state.valMax,
        target: state.target,
        minSelection: state.minSelection,
        maxSelection: state.maxSelection,
        straightLine: state.straightLine,
        comboWindowMs: activeDifficulty.comboWindowMs,
      },
      shareUrl: qs ? `../../index.html?${qs}` : '../../index.html',
    };
  },
  getPhase() {
    if (!isPlaying()) return 'title';
    if (game.isPaused()) return 'paused';
    return 'playing';
  },
  getMetrics() {
    const clears = game?._clears ?? 0;
    return {
      score: game?.score?.score ?? 0,
      elapsedMs: gameStartedAt > 0 ? Math.max(0, Date.now() - gameStartedAt) : 0,
      moves: clears,
      progress: Math.min(1, clears / 12),
      mistakes: 0,
      custom: {
        clears,
        combo: game?._combo ?? 0,
        maxCombo: game?._maxCombo ?? 0,
      },
    };
  },
  getVisibleState() {
    if (!game || !game.board || !game.board.grid || !canvas) {
      return { ready: false, animating: false, cells: [] };
    }
    const grid = game.board.grid;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width > 0 ? rect.width / canvas.width : 1;
    const scaleY = canvas.height > 0 ? rect.height / canvas.height : 1;
    const state = readFormState();
    const cells = grid.allCells().map((coord) => {
      const p = grid.toPixel(coord);
      const tile = game.board.getTile(coord);
      return {
        q: coord.q,
        r: coord.r,
        value: tile ? tile.value : null,
        locked: tile?.special === 'stone',
        x: Math.round(rect.left + p.x * scaleX),
        y: Math.round(rect.top + p.y * scaleY),
        neighbors: grid.neighbors(coord).map((n) => ({ q: n.q, r: n.r })),
      };
    });
    return {
      ready: true,
      animating: Boolean(game._animating),
      topology: game.topology,
      rule: {
        id: state.rule,
        target: state.target,
        minSelection: game.selection.minLength,
        maxSelection: game.selection.maxLength,
        straightLine: Boolean(game.selection.straightLine),
      },
      cells,
    };
  },
});
