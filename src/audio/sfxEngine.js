import {
  check,
  compile,
  locator,
  rat,
  eq,
  sub,
  toNumber,
  AudioEngine,
} from '../../vendor/tartlet-player.mjs';

/**
 * Zero-asset procedural Tartlet SFX Engine for Number Crush with per-category
 * cooldowns and sliding-window polyphony budgeting.
 *
 * Harmonized in F major to match `audio/soundtrack.tartlet`.
 */

const OPTS = { documentId: 'number-crush-sfx', blobIndex: '0' };
// F major pentatonic / major MIDI notes (F3..C6)
const SCALE_NOTES = [53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79, 81, 84];

const CATEGORY_COOLDOWNS_MS = {
  select: 28,
  backtrack: 30,
  clear: 45,
  land: 55,
  reject: 90,
  ui: 45,
};

const VOICE_WINDOW_MS = 250;
const MAX_VOICES_PER_WINDOW = 10;

export class SfxEngine {
  constructor(player = null) {
    this.player = player;
    this.engine = null;
    this.muted = false;
    this.volume = 0.85;
    this._cache = new Map();
    this._lastCategoryMs = new Map();
    this._voiceTimestamps = [];
    this._sustainedVoices = new Set();
  }

  /**
   * Must be invoked inside a user gesture (click / pointerdown / keydown).
   */
  async unlock() {
    if (!this.engine) {
      this.engine = await AudioEngine.create();
    }
    if (this.engine?.ctx && this.engine.ctx.state === 'suspended') {
      await this.engine.ctx.resume();
    }
    return this.engine;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopAllSustainedVoices();
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  _nowMs() {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  _pruneVoiceWindow(nowMs) {
    const cutoff = nowMs - VOICE_WINDOW_MS;
    while (this._voiceTimestamps.length > 0 && this._voiceTimestamps[0] < cutoff) {
      this._voiceTimestamps.shift();
    }
  }

  _canPlayCategory(category, priority = false) {
    const nowMs = this._nowMs();
    const cooldown = CATEGORY_COOLDOWNS_MS[category] ?? 0;
    if (cooldown > 0) {
      const prev = this._lastCategoryMs.get(category) ?? -Infinity;
      if (nowMs - prev < cooldown) return false;
    }

    this._pruneVoiceWindow(nowMs);
    if (!priority && this._voiceTimestamps.length >= MAX_VOICES_PER_WINDOW) {
      return false;
    }

    if (cooldown > 0) {
      this._lastCategoryMs.set(category, nowMs);
    }
    return true;
  }

  /**
   * Trigger a single synthesized voice directly through Tartlet's AudioEngine.
   * Normalizes numeric MIDI notes to `{ kind: 'midi', value }`.
   */
  _triggerVoice(controls, dur = 0.16, delayOffset = 0, priority = false) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    const nowMs = this._nowMs();
    this._pruneVoiceWindow(nowMs);
    if (!priority && this._voiceTimestamps.length >= MAX_VOICES_PER_WINDOW) return;

    this._voiceTimestamps.push(nowMs);
    const now = this.engine.ctx.currentTime + 0.006 + delayOffset;
    const gain = Math.min(0.65, (controls.gain ?? 0.25) * this.volume);
    const normalized = { ...controls, gain };
    if (typeof normalized.note === 'number') {
      normalized.note = { kind: 'midi', value: normalized.note };
    }
    this.engine.play(normalized, now, dur);
  }

  /**
   * Compile once, cache, and play a short Tartlet pattern stinger over cycle [0, 1].
   */
  _playPattern(source, gainScale = 1) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    let compiled = this._cache.get(source);
    if (!compiled) {
      const r = check(source, OPTS);
      if (!r.program) return;
      const program = compile(r.program, { locate: locator(source), ...OPTS });
      const cps = toNumber(r.program.settings.cps);
      compiled = { program, cps };
      this._cache.set(source, compiled);
    }

    const now = this.engine.ctx.currentTime + 0.01;
    const { program, cps } = compiled;
    const events = program.query({ begin: rat(0), end: rat(1) }, { provenance: false }).events;
    for (const ev of events) {
      if (!ev.whole || !eq(ev.whole.begin, ev.part.begin)) continue;
      const at = now + toNumber(ev.whole.begin) / cps;
      const dur = toNumber(sub(ev.whole.end, ev.whole.begin)) / cps;
      const val = {
        ...ev.value,
        gain: Math.min(0.65, (ev.value.gain ?? 0.28) * this.volume * gainScale),
      };
      this.engine.play(val, at, dur);
    }
  }

  // --- Number Crush Gameplay & UI SFX ---

  /**
   * Ascending crystalline pluck as the player selects consecutive hex tiles.
   */
  playTileSelect({ stepIndex = 0, xNorm = 0.5 } = {}) {
    if (!this._canPlayCategory('select')) return;
    const idx = Math.max(0, Math.min(SCALE_NOTES.length - 1, 3 + stepIndex));
    const midi = SCALE_NOTES[idx];
    const pan = 0.16 + Math.max(0, Math.min(1, xNorm)) * 0.68;
    this._triggerVoice(
      {
        note: midi,
        s: 'sine',
        fm: 0.85,
        fmh: 3,
        peak: 4,
        peakfreq: 1400,
        peakq: 2.2,
        lpf: Math.min(4800, 1600 + stepIndex * 320),
        attack: 0.002,
        decay: 0.09,
        sustain: 0.03,
        release: 0.1,
        pan,
        room: 0.2,
        gain: 0.26,
      },
      0.11
    );
  }

  /**
   * Softer downward pluck when dragging back to deselect the previous tile.
   */
  playTileBacktrack({ stepIndex = 0, xNorm = 0.5 } = {}) {
    if (!this._canPlayCategory('backtrack')) return;
    const idx = Math.max(0, Math.min(SCALE_NOTES.length - 1, 2 + stepIndex));
    const midi = SCALE_NOTES[idx];
    const pan = 0.16 + Math.max(0, Math.min(1, xNorm)) * 0.68;
    this._triggerVoice(
      {
        note: midi,
        s: 'triangle',
        lpf: 1200,
        attack: 0.003,
        decay: 0.07,
        sustain: 0.02,
        release: 0.08,
        pan,
        room: 0.14,
        gain: 0.2,
      },
      0.09
    );
  }

  /**
   * Satisfying harmonic clear chime; chains into a cached Tartlet stinger on combos.
   */
  playClear({ count = 2, combo = 1, xNorm = 0.5 } = {}) {
    if (!this._canPlayCategory('clear', true)) return;
    const pan = 0.16 + Math.max(0, Math.min(1, xNorm)) * 0.68;
    const rootIdx = Math.min(SCALE_NOTES.length - 3, 4 + Math.min(5, combo - 1));
    const notes = [SCALE_NOTES[rootIdx], SCALE_NOTES[rootIdx + 2]];
    if (count >= 3) notes.push(SCALE_NOTES[Math.min(SCALE_NOTES.length - 1, rootIdx + 4)]);

    notes.forEach((midi, i) => {
      this._triggerVoice(
        {
          note: midi,
          s: 'triangle',
          fm: 0.6,
          fmh: 2,
          lpf: Math.min(5200, 2200 + combo * 350),
          attack: 0.003,
          decay: 0.14,
          sustain: 0.05,
          release: 0.2,
          pan,
          room: 0.32,
          gain: 0.26,
        },
        0.2,
        i * 0.032,
        true
      );
    });

    if (combo >= 2) {
      this.playComboFanfare(combo);
    }
  }

  /**
   * Cached Tartlet pattern stinger for chained combos (x2, x3, x4+).
   */
  playComboFanfare(combo = 2) {
    if (combo >= 4) {
      this._playPattern(
        'setcpm(210/4); $: note("f5 a5 c6 e6 f6").echo(2, 1/12, 0.5).s("sine").fm(1.9).fmh(4).trem(5.2).tremdepth(0.25).attack(0.003).decay(0.18).sustain(0).release(0.28).room(0.44).gain(0.28);'
      );
    } else {
      this._playPattern(
        'setcpm(200/4); $: note("f5 a5 c6 e6").echo(2, 1/12, 0.45).s("sine").fm(1.1).fmh(2).attack(0.003).decay(0.16).sustain(0.04).release(0.22).room(0.38).gain(0.26);'
      );
    }
  }

  /**
   * Muted low thud when a selection fails the arithmetic rule.
   */
  playReject() {
    if (!this._canPlayCategory('reject', true)) return;
    this._triggerVoice(
      {
        note: 45,
        s: 'sawtooth',
        lpf: 620,
        attack: 0.004,
        decay: 0.1,
        sustain: 0.02,
        release: 0.12,
        room: 0.15,
        gain: 0.24,
      },
      0.13,
      0,
      true
    );
    this._triggerVoice(
      {
        note: 43,
        s: 'sawtooth',
        lpf: 520,
        attack: 0.004,
        decay: 0.12,
        sustain: 0.02,
        release: 0.14,
        room: 0.15,
        gain: 0.2,
      },
      0.14,
      0.055,
      true
    );
  }

  /**
   * Subtle tactile pop when refilled tiles settle onto the hex board.
   */
  playTileLand() {
    if (!this._canPlayCategory('land')) return;
    this._triggerVoice(
      {
        note: 50,
        s: 'sine',
        lpf: 950,
        attack: 0.002,
        decay: 0.055,
        sustain: 0,
        release: 0.05,
        room: 0.12,
        gain: 0.16,
      },
      0.06
    );
  }

  playUiClick() {
    if (!this._canPlayCategory('ui')) return;
    this._triggerVoice(
      {
        s: 'click',
        hpf: 2400,
        decay: 0.03,
        sustain: 0,
        gain: 0.24,
      },
      0.04
    );
  }

  // --- Sustained Continuous Voices (optional API) ---

  stopSustainedVoice(id) {
    if (this._sustainedVoices.has(id) && this.player && typeof this.player.noteOff === 'function') {
      this.player.noteOff(id);
    }
    this._sustainedVoices.delete(id);
  }

  stopAllSustainedVoices() {
    for (const id of Array.from(this._sustainedVoices)) {
      this.stopSustainedVoice(id);
    }
  }
}
