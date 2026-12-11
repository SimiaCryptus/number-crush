import { defineTartletPlayer } from '../../vendor/tartlet-player.mjs';
import { SfxEngine } from './sfxEngine.js';
import { createAudioSync } from './audioSync.js';

/**
 * Coordinates the adaptive Tartlet soundtrack (`<tartlet-player>`) and procedural SfxEngine.
 * Strictly defers Web Audio startup until the first user gesture.
 *
 * Performance safeguards:
 *  - Batches & debounces `player.setParams()` (~200ms steady-state cadence, 60ms min debounce
 *    floor for discrete state transitions)
 *  - Quantizes and diffs every parameter against the last sent snapshot, transmitting only
 *    changed keys and skipping worker IPC when nothing meaningfully changed
 */

const PARAM_BATCH_INTERVAL = 0.2; // 5 Hz steady-state batching
const PARAM_URGENT_DEBOUNCE = 0.06; // Min debounce floor for discrete state changes

function quantize(val, step) {
  return Math.round(val / step) * step;
}

export class AudioManager {
  constructor(playerElement, { onAudioChange } = {}) {
    defineTartletPlayer();
    this.player = playerElement;
    this.sfx = new SfxEngine(playerElement);
    this._onAudioChange = typeof onAudioChange === 'function' ? onAudioChange : null;
    this.unlocked = false;
    this.muted = false;
    this.musicEnabled = true;
    this.sfxMuted = false;
    this.volume = 1;
    this._sourceLoaded = false;

    // Batch / debounce state
    this._paramAccum = 0;
    this._urgentDirty = false;
    this._prevDiscreteKey = '';
    this._lastParams = null;
    this._sentParams = {};
    this._paramFlushCount = 0;

    // Smoothed soundtrack parameters
    this._cutoff = 1200;
    this._energy = 0.42;
    this._space = 0.28;
    this._tension = 0.18;

    this.audioSync = createAudioSync({
      onApply: (prefs, meta) => this._applyAudioPrefs(prefs, meta),
    });
  }

  _applyAudioPrefs(prefs, meta) {
    this.muted = Boolean(prefs.muted);
    this.musicEnabled = !prefs.musicMuted;
    this.sfxMuted = Boolean(prefs.muted || prefs.sfxMuted);
    this.volume = prefs.volume;
    this.sfx.setMuted(this.sfxMuted);
    this.sfx.setVolume(0.85 * this.volume);

    if (this.player) {
      if (this.muted || !this.musicEnabled) {
        if (this.player.playing) this.player.stop();
      } else if (this.unlocked && !this.player.playing) {
        this.player.play().catch(() => {});
      }
    }

    if (this._onAudioChange) {
      this._onAudioChange(prefs, meta);
    }
  }

  get paramFlushCount() {
    return this._paramFlushCount;
  }

  getLastParams() {
    return this._lastParams ? { ...this._lastParams } : null;
  }

  async loadSoundtrack(url = './audio/soundtrack.tartlet') {
    if (this._sourceLoaded || !this.player) return;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return;
      this.player.source = await resp.text();
      this._sourceLoaded = true;
      this._sentParams = {};
    } catch (err) {
      console.warn('Could not load Tartlet soundtrack:', err);
    }
  }

  /**
   * Call inside a user gesture (click, pointerdown, keydown) to unlock Web Audio.
   */
  async unlockAndStartMusic() {
    await this.sfx.unlock();
    this.unlocked = true;
    if (!this._sourceLoaded) {
      await this.loadSoundtrack();
    }
    if (!this.audioSync.isMusicMuted() && this.player && !this.player.playing) {
      try {
        await this.player.play();
      } catch (err) {
        console.warn('Tartlet player play() deferred:', err);
      }
    }
  }

  toggleMute() {
    this.audioSync.toggleMute();
    return this.audioSync.isMuted();
  }

  setMuted(muted) {
    this.audioSync.set({ muted: Boolean(muted) });
  }

  setMusicEnabled(enabled) {
    this.audioSync.set({ musicMuted: !enabled });
  }

  destroy() {
    this.audioSync.destroy();
  }

  /**
   * Continuously steer Tartlet soundtrack `param(...)` values from live Number Crush telemetry:
   *  - combo: active chain combo multiplier (0, 1, 2, 3...)
   *  - selectionLen: currently dragged chain length (0..maxSelection)
   *  - comboPressure: 0..1 urgency when a combo timer is active and ticking down
   */
  update(dt, { combo = 0, selectionLen = 0, comboPressure = 0, discreteStateKey = '' } = {}) {
    if (!this.unlocked || this.muted) return;

    const discreteKey = `${combo > 1 ? 1 : 0}|${selectionLen > 0 ? 1 : 0}|${discreteStateKey}`;
    if (discreteKey !== this._prevDiscreteKey) {
      this._prevDiscreteKey = discreteKey;
      this._urgentDirty = true;
    }

    this._paramAccum += dt;
    const minInterval = this._urgentDirty ? PARAM_URGENT_DEBOUNCE : PARAM_BATCH_INTERVAL;
    if (this._paramAccum < minInterval || !this.player || !this.player.playing) return;
    this._paramAccum = 0;
    this._urgentDirty = false;

    const targetCutoff = Math.min(
      4000,
      1100 + combo * 260 + selectionLen * 180 + comboPressure * 420
    );
    const targetEnergy = Math.min(0.92, 0.34 + combo * 0.08 + selectionLen * 0.04);
    const targetSpace = Math.min(0.7, 0.24 + selectionLen * 0.08 + (combo >= 2 ? 0.12 : 0));
    const targetTension = Math.max(
      0.12,
      Math.min(0.88, 0.14 + comboPressure * 0.55 + Math.max(0, selectionLen - 1) * 0.08)
    );

    const k = 0.45;
    this._cutoff += (targetCutoff - this._cutoff) * k;
    this._energy += (targetEnergy - this._energy) * k;
    this._space += (targetSpace - this._space) * k;
    this._tension += (targetTension - this._tension) * k;

    const nextParams = {
      cutoff: quantize(this._cutoff, 50),
      energy: Number(quantize(this._energy, 0.02).toFixed(2)),
      space: Number(quantize(this._space, 0.02).toFixed(2)),
      tension: Number(quantize(this._tension, 0.02).toFixed(2)),
    };

    const delta = {};
    let changed = false;
    for (const key in nextParams) {
      if (this._sentParams[key] !== nextParams[key]) {
        delta[key] = nextParams[key];
        this._sentParams[key] = nextParams[key];
        changed = true;
      }
    }

    this._lastParams = nextParams;
    if (changed) {
      this._paramFlushCount += 1;
      this.player.setParams(delta);
    }
  }
}
