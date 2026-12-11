// Zero-FOUC theme boot for Number Crush (external script for strict CSP compliance).
(() => {
  try {
    const supported = new Set([
      'mainMenu',
      'newGame',
      'hardcoreMode',
      'synthwave',
      'hydroZone',
      'jungleBiome',
      'questLog',
      'powerUp',
      'rosewood',
      'amberCrt',
    ]);
    const aliases = {
      dark: 'mainMenu',
      slate: 'mainMenu',
      midnight: 'mainMenu',
      cosmic: 'mainMenu',
      light: 'newGame',
      paper: 'newGame',
      ivory: 'newGame',
      classic: 'newGame',
      highContrast: 'hardcoreMode',
      contrast: 'hardcoreMode',
      blueprint: 'hydroZone',
      aegean: 'hydroZone',
      nile: 'hydroZone',
      forest: 'jungleBiome',
      emeraldCavern: 'jungleBiome',
      amazonia: 'jungleBiome',
      terracotta: 'questLog',
      ochrePaper: 'questLog',
      matcha: 'powerUp',
      solarpunk: 'powerUp',
      neon: 'synthwave',
      vaporwave: 'synthwave',
      saveRoom: 'hydroZone',
      voidRunner: 'mainMenu',
      finalBoss: 'synthwave',
      lavaLevel: 'synthwave',
      rainbowRoad: 'questLog',
    };
    const lightSet = new Set([
      'newGame',
      'questLog',
      'powerUp',
      'rainbowRoad',
      'light',
      'paper',
      'ivory',
      'classic',
      'terracotta',
      'ochrePaper',
      'matcha',
      'solarpunk',
      'sakura',
    ]);

    const params = new URLSearchParams(window.location.search);
    const urlTheme = params.get('theme');
    const override = localStorage.getItem('cognotik:theme:game:number-crush');
    const siteChoice = localStorage.getItem('cognotik:theme');
    const legacy = !siteChoice ? localStorage.getItem('number-crush-theme') : null;
    const choice =
      urlTheme ||
      (override && supported.has(override) ? override : null) ||
      siteChoice ||
      legacy ||
      'auto';

    const dark = !window.matchMedia || window.matchMedia('(prefers-color-scheme: dark)').matches;
    const candidate = choice === 'auto' ? (dark ? 'mainMenu' : 'newGame') : choice;
    let resolved = supported.has(candidate) ? candidate : null;
    if (!resolved) {
      let hop = candidate;
      for (let i = 0; i < 3; i++) {
        const next = aliases[hop];
        if (!next) break;
        if (supported.has(next)) {
          resolved = next;
          break;
        }
        hop = next;
      }
    }
    if (!resolved) {
      resolved = lightSet.has(candidate) ? 'newGame' : 'mainMenu';
    }

    const root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.dataset.themeChoice = choice;
    root.dataset.themeScheme = lightSet.has(resolved) ? 'light' : 'dark';
  } catch (_) {
    document.documentElement.setAttribute('data-theme', 'mainMenu');
    document.documentElement.dataset.themeScheme = 'dark';
  }
})();
