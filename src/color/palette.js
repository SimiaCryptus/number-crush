import { themes, defaultTheme, getTheme, applyTheme } from '../../themes.js';
import { parseOklchToOklab, tweakOklab, oklabToCss } from './oklab.js';
import { createThemeSync } from './themeSync.js';

export const TOKEN_MAP = {
  canvas: '--color-canvas',
  surface1: '--color-surface-1',
  surface2: '--color-surface-2',
  text: '--color-text',
  textMuted: '--color-text-muted',
  border: '--color-border',
  link: '--color-link',
  brand: '--color-brand',
  brandHover: '--color-brand-hover',
  accent: '--color-accent',
  onAccent: '--color-on-accent',
  accentAlt: '--color-accent-alt',
  selected: '--color-selected',
  danger: '--color-danger',
  warning: '--color-warning',
  success: '--color-success',
  tile0: '--color-tile-0',
  tile1: '--color-tile-1',
  tile2: '--color-tile-2',
  tile3: '--color-tile-3',
  tile4: '--color-tile-4',
  tile5: '--color-tile-5',
  tile6: '--color-tile-6',
  tile7: '--color-tile-7',
  tile8: '--color-tile-8',
  tile9: '--color-tile-9',
};

export class ThemePalette {
  constructor(tokenMap = TOKEN_MAP) {
    this.tokenMap = tokenMap;
    this.current = {};
    this.css = {};
    this.isLight = false;
    this.id = defaultTheme;
    this.setTheme(defaultTheme);
  }

  setTheme(id) {
    const t = getTheme(id) || getTheme(defaultTheme);
    this.id = t.id;
    this.isLight = t.colorScheme === 'light';
    for (const [key, prop] of Object.entries(this.tokenMap)) {
      this.current[key] = parseOklchToOklab(t.tokens[prop]);
      this.css[key] = oklabToCss(this.current[key]);
    }
  }

  get(key, alpha = 1) {
    const c = this.current[key] || this.current.brand;
    if (alpha >= 0.999) return this.css[key] || oklabToCss(c);
    return oklabToCss(c, alpha);
  }

  tinted(key, { dL = 0, chromaScale = 1, hueShiftDeg = 0, alpha = 1 } = {}) {
    const base = this.current[key] || this.current.brand;
    return oklabToCss(tweakOklab(base, dL, chromaScale, hueShiftDeg), alpha);
  }

  tileStyle(value) {
    const idx = ((value % 10) + 10) % 10;
    const key = `tile${idx}`;
    return {
      key,
      base: this.get(key),
      glow: this.tinted(key, { dL: this.isLight ? 0.14 : 0.1, chromaScale: 1.05 }),
      shade: this.tinted(key, { dL: this.isLight ? -0.14 : -0.18, chromaScale: 0.92 }),
      rim: this.tinted(key, { dL: this.isLight ? 0.2 : 0.16, chromaScale: 0.9 }),
    };
  }
}

export const themePalette = new ThemePalette();

export function initThemePicker({ listEl, dropdownEl, onSelect } = {}) {
  function syncActiveButton(activeId) {
    if (!listEl) return;
    for (const el of listEl.querySelectorAll('.theme-option')) {
      el.classList.toggle('active', el.dataset.themeId === activeId);
    }
  }

  const sync = createThemeSync({
    gameId: 'number-crush',
    themes,
    legacyStorageKeys: ['number-crush-theme'],
    onApply: (themeId, meta) => {
      applyTheme(themeId);
      themePalette.setTheme(themeId);
      syncActiveButton(themeId);
      onSelect?.(themeId, meta);
    },
  });

  if (!listEl) return sync;

  const activeId = sync.getTheme();
  listEl.innerHTML = '';
  for (const t of themes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-option';
    btn.dataset.themeId = t.id;
    if (t.id === activeId) btn.classList.add('active');

    const chips = document.createElement('span');
    chips.className = 'theme-chips';
    for (const key of ['canvas', 'brand', 'accent']) {
      const dot = document.createElement('i');
      dot.style.background = t.swatches[key];
      chips.append(dot);
    }

    const label = document.createElement('span');
    label.textContent = t.label;
    btn.append(chips, label);

    btn.addEventListener('click', () => {
      sync.select(t.id);
      if (dropdownEl) dropdownEl.open = false;
    });
    listEl.append(btn);
  }

  // Close dropdown when clicking outside.
  if (dropdownEl) {
    document.addEventListener('click', (e) => {
      if (dropdownEl.open && !dropdownEl.contains(e.target)) {
        dropdownEl.open = false;
      }
    });
  }

  return sync;
}
