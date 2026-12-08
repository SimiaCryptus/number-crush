// Entry point: bootstrap the game onto the canvas from a config menu.

import { Game } from './game/Game.js';
import { makeRule, RULE_REGISTRY } from './rules/rules/index.js';
import { initThemePicker } from './color/palette.js';
import { AudioManager } from './audio/audioManager.js';
import { createUrlSettings, parsers } from './urlSettings.js';

const canvas = document.getElementById('board');
const form = document.getElementById('config-form');
const menu = document.getElementById('config-menu');
const gameArea = document.getElementById('game-area');
const restartBtn = document.getElementById('restart-btn');
const ruleSelect = document.getElementById('cfg-rule');
const targetField = document.getElementById('cfg-target-field');
const targetInput = document.getElementById('cfg-target');
const themeList = document.getElementById('theme-list');
const themeDropdown = document.querySelector('.theme-dropdown');
const tartletPlayer = document.getElementById('soundtrack-player');
const muteBtn = document.getElementById('btn-mute');
const audioDrawerBtn = document.getElementById('btn-audio-drawer');
const audioDrawer = document.getElementById('audio-drawer');

let game = null;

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

muteBtn?.addEventListener('click', async () => {
  const muted = audio.toggleMute();
  if (!muted) {
    if (!audio.unlocked) {
      await audio.unlockAndStartMusic();
    }
    audio.sfx.playUiClick();
  }
});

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

// Populate rule options from the registry.
const RULE_IDS = Object.keys(RULE_REGISTRY);
for (const [id, meta] of Object.entries(RULE_REGISTRY)) {
  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = meta.label;
  ruleSelect.appendChild(opt);
}

const urlSettings = createUrlSettings({
  schema: {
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

// Show/hide the target input based on whether the rule uses it.
function syncTargetVisibility() {
  const meta = RULE_REGISTRY[ruleSelect.value];
  if (meta && meta.usesTarget) {
    targetField.style.display = '';
    if (meta.defaultTarget != null && targetInput.value === '') {
      targetInput.value = String(meta.defaultTarget);
    }
  } else {
    targetField.style.display = 'none';
  }
}

function readFormState() {
  const num = (id, fallback) => {
    const v = Number(document.getElementById(id).value);
    return Number.isFinite(v) ? v : fallback;
  };

  const cols = Math.max(2, Math.min(16, num('cfg-cols', 8)));
  const rows = Math.max(2, Math.min(16, num('cfg-rows', 9)));
  const size = Math.max(12, Math.min(48, num('cfg-size', 30)));
  // Allow negative tiles: min value ranges -9..1, max value 1..9.
  const valMin = Math.max(-9, Math.min(1, num('cfg-val-min', 1)));
  const valMax = Math.max(1, Math.min(9, Math.max(valMin, num('cfg-val-max', 9))));
  const minSelection = Math.max(1, Math.min(16, num('cfg-min-sel', 2)));
  const maxSelection = Math.max(minSelection, Math.min(16, num('cfg-max-sel', 4)));
  const rule = RULE_REGISTRY[ruleSelect.value] ? ruleSelect.value : 'sumEquals';
  const meta = RULE_REGISTRY[rule];
  // Target number ranges 2..20.
  const target = Math.max(2, Math.min(20, num('cfg-target', meta?.defaultTarget ?? 10)));
  const straightLine = document.getElementById('cfg-straight-line')?.checked ?? false;
  const suppressZero = document.getElementById('cfg-suppress-zero')?.checked ?? false;

  return {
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
    useRuleDefaultTarget && meta?.usesTarget && meta.defaultTarget != null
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
  syncTargetVisibility();
}

function syncUrlFromForm() {
  const state = readFormState();
  const meta = RULE_REGISTRY[state.rule];
  urlSettings.write({
    ...state,
    target: meta?.usesTarget ? state.target : null,
  });
}

// Hydrate initial form values from URL query params (if any).
const bootParams = new URLSearchParams(window.location.search);
applyStateToForm(urlSettings.read(), {
  useRuleDefaultTarget: bootParams.has('rule') && !bootParams.has('target'),
});

urlSettings.onNavigate((next) => {
  const params = new URLSearchParams(window.location.search);
  applyStateToForm(next, {
    useRuleDefaultTarget: params.has('rule') && !params.has('target'),
  });
});

ruleSelect.addEventListener('change', () => {
  const meta = RULE_REGISTRY[ruleSelect.value];
  if (meta && meta.usesTarget && meta.defaultTarget != null) {
    targetInput.value = String(meta.defaultTarget);
  }
  syncTargetVisibility();
  syncUrlFromForm();
});

form.addEventListener('change', (e) => {
  if (e.target === ruleSelect) return;
  syncUrlFromForm();
});

function readConfig() {
  const state = readFormState();
  return {
    cols: state.cols,
    rows: state.rows,
    size: state.size,
    valueRange: [state.valMin, state.valMax],
    rule: makeRule(state.rule, state.target),
    minSelection: state.minSelection,
    maxSelection: state.maxSelection,
    straightLine: state.straightLine,
    suppressZero: state.suppressZero,
  };
}

function startGame() {
  if (game) game.destroy();
  syncUrlFromForm();
  const config = readConfig();
  game = new Game(canvas, { ...config, audio });
  // Expose for debugging in the console.
  window.__numberCrush = game;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  await audio.unlockAndStartMusic();
  audio.sfx.playUiClick();
  menu.style.display = 'none';
  gameArea.style.display = '';
  startGame();
});

restartBtn?.addEventListener('click', () => {
  audio.sfx.playUiClick();
  gameArea.style.display = 'none';
  menu.style.display = '';
  if (game) {
    game.destroy();
    game = null;
  }
});
