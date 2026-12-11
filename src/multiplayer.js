// Multiplayer adapter for Number Crush.
// Integrates with window.CognotikMultiplayer (js/multiplayer.js) for
// Parallel Attack (VS Blitz) and Seeded Sprint modes while keeping
// single-player 100% offline when no room is active.

const SCORE_THROTTLE_MS = 1000;
const ATTACK_STALE_MS = 12000;
const COUNTDOWN_MS = 3000;
const LATE_JOIN_MIN_REMAINING_MS = 10000;

function formatClock(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function defaultDurationForMode(modeId) {
  return modeId === 'sprint' ? 90 : 120;
}

function generateSeed() {
  try {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] || 1;
  } catch {
    return Math.floor(Math.random() * 0xffffffff) >>> 0 || 1;
  }
}

export function initMultiplayer({
  applyStateToForm,
  launchSeededGame,
  getGame,
  readFormState,
  returnToMenu,
  audio,
  onActiveChange,
}) {
  const sdk = window.CognotikMultiplayer;
  if (!sdk) {
    return {
      isActive: () => false,
      leave: () => {},
    };
  }

  // DOM elements
  const bannerEl = document.getElementById('mp-banner');
  const bannerModeEl = document.getElementById('mp-mode-badge');
  const bannerStatusEl = document.getElementById('mp-banner-status');
  const bannerQrEl = document.getElementById('mp-qr');
  const copyBtn = document.getElementById('mp-copy-btn');
  const startMatchBtn = document.getElementById('mp-start-btn');
  const rivalsEl = document.getElementById('mp-rivals');
  const timerCardEl = document.getElementById('mp-timer-card');
  const timerValEl = document.getElementById('mp-timer');
  const toastEl = document.getElementById('mp-toast');
  const countdownEl = document.getElementById('mp-countdown');
  const boardWrapEl = document.getElementById('board-wrap');
  const resultsModalEl = document.getElementById('mp-results-modal');
  const resultsTitleEl = document.getElementById('mp-results-title');
  const resultsSubtitleEl = document.getElementById('mp-results-subtitle');
  const resultsListEl = document.getElementById('mp-results-list');
  const rematchBtn = document.getElementById('mp-rematch-btn');
  const leaveResultsBtn = document.getElementById('mp-leave-btn');

  // Room & match state
  let active = false;
  let roomId = null;
  let mode = 'vs-attack';
  let hostId = null;
  let myUid = null;
  let roomSettings = {};
  let currentSeed = 1;
  let durationSec = 120;
  let round = 1;
  let phase = 'idle'; // 'idle' | 'waiting' | 'countdown' | 'playing' | 'spectating' | 'finished'
  let matchStartAt = 0;
  let matchEndAt = 0;
  let finishSentForRound = 0;
  let replaying = false;

  let players = [];
  let liveStats = new Map(); // uid -> { score, combo, clears, locked }
  let finishRecords = new Map(); // uid -> { score, clears, maxCombo, seq }

  // Timers
  let clockInterval = null;
  let scoreThrottleTimer = null;
  let lastScoreSentAt = 0;
  let pendingScorePayload = null;
  let toastTimer = null;
  let flashTimer = null;

  function setActive(next) {
    if (active === next) return;
    active = next;
    onActiveChange?.(active);
  }

  function clearClock() {
    if (clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  }

  function clearScoreThrottle() {
    if (scoreThrottleTimer) {
      clearTimeout(scoreThrottleTimer);
      scoreThrottleTimer = null;
    }
    pendingScorePayload = null;
  }

  function effectiveHostId() {
    const hostPlayer = players.find((p) => p.uid === hostId && p.connected);
    if (hostPlayer) return hostPlayer.uid;
    const firstConnected = players.find((p) => p.connected);
    return firstConnected ? firstConnected.uid : hostId;
  }

  function isHost() {
    return Boolean(myUid && myUid === effectiveHostId());
  }

  function playerName(uid) {
    const p = players.find((x) => x.uid === uid);
    return p?.name || 'Player';
  }

  function connectedPlayers() {
    return players.filter((p) => p.connected);
  }

  function showToast(message, variant = 'info') {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.className = `mp-toast mp-toast-${variant}`;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.hidden = true;
    }, 2600);
  }

  function flashBoardAttack() {
    if (!boardWrapEl) return;
    boardWrapEl.classList.remove('mp-attack-flash');
    void boardWrapEl.offsetWidth;
    boardWrapEl.classList.add('mp-attack-flash');
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      boardWrapEl.classList.remove('mp-attack-flash');
    }, 520);
  }

  function updateCountdownOverlay(text) {
    if (!countdownEl) return;
    if (!text) {
      countdownEl.hidden = true;
      countdownEl.textContent = '';
      return;
    }
    countdownEl.textContent = text;
    countdownEl.hidden = false;
  }

  function renderBanner() {
    if (!bannerEl) return;
    if (!active || phase !== 'waiting') {
      bannerEl.hidden = true;
      return;
    }

    bannerEl.hidden = false;
    const modeLabel =
      mode === 'sprint'
        ? `SEEDED SPRINT · ${formatClock(durationSec * 1000)}`
        : `VS ATTACK · ${formatClock(durationSec * 1000)}`;
    if (bannerModeEl) bannerModeEl.textContent = modeLabel;

    const onlineCount = connectedPlayers().length;
    const ready = onlineCount >= 2;

    if (bannerStatusEl) {
      if (isHost()) {
        bannerStatusEl.textContent = ready
          ? `${onlineCount} players in room — ready to start!`
          : `Waiting for a rival to join (${onlineCount} connected)…`;
      } else {
        bannerStatusEl.textContent = ready
          ? `${onlineCount} players connected — waiting for host to start…`
          : `Connected (${onlineCount}) — waiting for host…`;
      }
    }

    if (bannerQrEl && typeof sdk.renderQrSvg === 'function') {
      const shareUrl = sdk.getShareUrl();
      if (bannerQrEl.dataset.url !== shareUrl) {
        bannerQrEl.dataset.url = shareUrl;
        bannerQrEl.innerHTML = sdk.renderQrSvg(shareUrl, 104);
      }
    }

    if (startMatchBtn) {
      startMatchBtn.hidden = !isHost();
      startMatchBtn.disabled = !ready;
    }
  }

  function renderRivals() {
    if (!rivalsEl) return;
    if (!active) {
      rivalsEl.hidden = true;
      rivalsEl.replaceChildren();
      return;
    }

    rivalsEl.hidden = false;
    const hostUid = effectiveHostId();
    const entries = players.map((p) => {
      const stats = liveStats.get(p.uid) || { score: 0, combo: 0, clears: 0, locked: 0 };
      const fin = finishRecords.get(p.uid);
      return {
        uid: p.uid,
        name: p.name || 'Player',
        connected: Boolean(p.connected),
        isSelf: p.uid === myUid,
        isHost: p.uid === hostUid,
        score: fin ? fin.score : stats.score,
        combo: stats.combo,
        locked: stats.locked,
        finished: Boolean(fin),
      };
    });

    entries.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const frag = document.createDocumentFragment();
    entries.forEach((entry, idx) => {
      const card = document.createElement('div');
      card.className = 'mp-rival-card';
      if (entry.isSelf) card.classList.add('is-self');
      if (!entry.connected) card.classList.add('is-offline');
      if (idx === 0 && entry.score > 0) card.classList.add('is-leader');
      card.dataset.uid = entry.uid;

      const topRow = document.createElement('div');
      topRow.className = 'mp-rival-top';

      const dot = document.createElement('span');
      dot.className = 'mp-dot';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'mp-rival-name';
      nameSpan.textContent = `${entry.name}${entry.isSelf ? ' (You)' : ''}`;

      topRow.append(dot, nameSpan);

      if (entry.finished) {
        const doneTag = document.createElement('span');
        doneTag.className = 'mp-badge mp-badge-done';
        doneTag.textContent = '✓';
        doneTag.title = 'Finished';
        topRow.append(doneTag);
      }

      const botRow = document.createElement('div');
      botRow.className = 'mp-rival-meta';

      const scoreSpan = document.createElement('span');
      scoreSpan.className = 'mp-rival-score';
      scoreSpan.textContent = String(entry.score);
      botRow.append(scoreSpan);

      if (entry.combo > 1) {
        const comboBadge = document.createElement('span');
        comboBadge.className = 'mp-badge mp-badge-combo';
        comboBadge.textContent = `×${entry.combo}`;
        botRow.append(comboBadge);
      }

      if (entry.locked > 0) {
        const lockBadge = document.createElement('span');
        lockBadge.className = 'mp-badge mp-badge-lock';
        lockBadge.textContent = `🔒${entry.locked}`;
        lockBadge.title = `${entry.locked} locked tile${entry.locked > 1 ? 's' : ''}`;
        botRow.append(lockBadge);
      }

      card.append(topRow, botRow);
      frag.append(card);
    });

    rivalsEl.replaceChildren(frag);
  }

  function updateTimerDisplay(remainingMs) {
    if (!timerCardEl || !timerValEl) return;
    timerCardEl.hidden = !active;
    timerValEl.textContent = formatClock(remainingMs);
    timerCardEl.classList.toggle(
      'mp-timer-warn',
      phase === 'playing' && remainingMs <= 15000 && remainingMs > 5000
    );
    timerCardEl.classList.toggle('mp-timer-urgent', phase === 'playing' && remainingMs <= 5000);
  }

  function renderResultsModal() {
    if (!resultsModalEl || !resultsListEl) return;
    const standings = players.map((p) => {
      const fin = finishRecords.get(p.uid);
      const live = liveStats.get(p.uid) || { score: 0, combo: 0, clears: 0 };
      return {
        uid: p.uid,
        name: p.name || 'Player',
        isSelf: p.uid === myUid,
        score: fin ? fin.score : live.score,
        clears: fin ? fin.clears : live.clears,
        maxCombo: fin ? fin.maxCombo : live.combo,
        seq: fin ? fin.seq : Number.MAX_SAFE_INTEGER,
        finished: Boolean(fin),
      };
    });

    standings.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.maxCombo !== a.maxCombo) return b.maxCombo - a.maxCombo;
      return a.seq - b.seq;
    });

    const winner = standings[0];
    if (resultsTitleEl) {
      if (winner && winner.isSelf && standings.length > 1) {
        resultsTitleEl.textContent = 'VICTORY!';
      } else {
        resultsTitleEl.textContent = 'MATCH COMPLETE';
      }
    }
    if (resultsSubtitleEl) {
      const modeName = mode === 'sprint' ? 'Seeded Sprint' : 'VS Attack';
      resultsSubtitleEl.textContent = `${modeName} · Round ${round}`;
    }

    const frag = document.createDocumentFragment();
    standings.forEach((row, idx) => {
      const li = document.createElement('li');
      li.className = 'mp-result-row';
      if (idx === 0) li.classList.add('is-winner');
      if (row.isSelf) li.classList.add('is-self');

      const rankEl = document.createElement('span');
      rankEl.className = 'mp-result-rank';
      rankEl.textContent = `#${idx + 1}`;

      const nameEl = document.createElement('span');
      nameEl.className = 'mp-result-name';
      nameEl.textContent = `${row.name}${row.isSelf ? ' (You)' : ''}`;

      const detailEl = document.createElement('span');
      detailEl.className = 'mp-result-detail';
      detailEl.textContent = `${row.clears} clears · max ×${Math.max(1, row.maxCombo)}`;

      const scoreEl = document.createElement('span');
      scoreEl.className = 'mp-result-score';
      scoreEl.textContent = String(row.score);

      li.append(rankEl, nameEl, detailEl, scoreEl);
      frag.append(li);
    });
    resultsListEl.replaceChildren(frag);

    if (rematchBtn) {
      rematchBtn.hidden = !isHost();
      rematchBtn.disabled = connectedPlayers().length < 2;
    }

    resultsModalEl.hidden = false;
  }

  function flushScoreUpdate(payload, immediate = false) {
    if (!active || !myUid) return;
    liveStats.set(myUid, {
      score: payload.score,
      combo: payload.combo,
      clears: payload.clears,
      locked: payload.locked,
    });
    renderRivals();

    const now = Date.now();
    const elapsed = now - lastScoreSentAt;
    if (immediate || elapsed >= SCORE_THROTTLE_MS) {
      clearScoreThrottle();
      lastScoreSentAt = now;
      sdk.send('score:update', payload);
    } else {
      pendingScorePayload = payload;
      if (!scoreThrottleTimer) {
        scoreThrottleTimer = setTimeout(() => {
          scoreThrottleTimer = null;
          if (pendingScorePayload) {
            const p = pendingScorePayload;
            pendingScorePayload = null;
            lastScoreSentAt = Date.now();
            sdk.send('score:update', p);
          }
        }, SCORE_THROTTLE_MS - elapsed);
      }
    }
  }

  function pickTopRival() {
    const rivals = players.filter((p) => p.connected && p.uid !== myUid);
    if (rivals.length === 0) return null;
    rivals.sort((a, b) => {
      const sa = liveStats.get(a.uid)?.score ?? 0;
      const sb = liveStats.get(b.uid)?.score ?? 0;
      return sb - sa;
    });
    return rivals[0];
  }

  function handleLocalClear(info) {
    if (!active || phase !== 'playing') return;

    flushScoreUpdate({
      score: info.score,
      combo: info.combo,
      clears: info.clears,
      locked: info.locked,
    });

    if (mode !== 'vs-attack') return;

    const chainBonus = info.count >= 4 ? info.count - 3 : 0;
    const comboBonus = info.combo >= 3 ? 1 : 0;
    const attackPower = Math.min(3, chainBonus + comboBonus);
    if (attackPower <= 0) return;

    const connectedRivals = players.filter((p) => p.connected && p.uid !== myUid);
    if (connectedRivals.length === 0) return;

    if (attackPower >= 3 && connectedRivals.length > 1) {
      sdk.send('attack:lock_tiles', {
        count: 1,
        chainLen: info.count,
        combo: info.combo,
        allRivals: true,
      });
      showToast('⚔ Sent 1 lock to ALL rivals!', 'outgoing');
    } else {
      const target = pickTopRival();
      if (!target) return;
      sdk.send(
        'attack:lock_tiles',
        {
          count: attackPower,
          chainLen: info.count,
          combo: info.combo,
        },
        { targetId: target.uid }
      );
      showToast(
        `⚔ Sent ${attackPower} lock${attackPower > 1 ? 's' : ''} to ${target.name}!`,
        'outgoing'
      );
    }
  }

  function finishLocalMatch() {
    if (phase === 'finished') return;
    phase = 'finished';
    clearClock();
    updateCountdownOverlay('');
    updateTimerDisplay(0);

    const game = getGame();
    game?.setFrozen(true);

    if (finishSentForRound !== round && myUid) {
      finishSentForRound = round;
      const stats = game
        ? game.getStats()
        : { score: 0, combo: 0, clears: 0, maxCombo: 0, locked: 0 };
      flushScoreUpdate(
        {
          score: stats.score,
          combo: stats.combo,
          clears: stats.clears,
          locked: stats.locked,
        },
        true
      );
      sdk.send(
        'match:finish',
        {
          round,
          score: stats.score,
          clears: stats.clears,
          maxCombo: stats.maxCombo,
        },
        { claimKey: `finish:${round}:${myUid}` }
      );
      if (!finishRecords.has(myUid)) {
        finishRecords.set(myUid, {
          score: stats.score,
          clears: stats.clears,
          maxCombo: stats.maxCombo,
          seq: Number.MAX_SAFE_INTEGER - 1,
        });
      }
    }

    renderRivals();
    renderResultsModal();
  }

  function startMatchClock(payload, { silent = false } = {}) {
    if (!payload) return;
    const targetRound = Number(payload.round || round);
    if (targetRound < round) return;
    round = targetRound;
    durationSec = Number(payload.durationSec || durationSec || defaultDurationForMode(mode));
    matchStartAt = Number(payload.startAt || Date.now());
    matchEndAt = matchStartAt + durationSec * 1000;

    if (resultsModalEl) resultsModalEl.hidden = true;
    clearClock();

    const tick = () => {
      const now = Date.now();
      const game = getGame();

      if (now < matchStartAt) {
        phase = 'countdown';
        game?.setFrozen(true);
        const secLeft = Math.ceil((matchStartAt - now) / 1000);
        updateCountdownOverlay(String(secLeft));
        updateTimerDisplay(durationSec * 1000);
        renderBanner();
        return;
      }

      const remaining = matchEndAt - now;
      if (remaining <= 0) {
        finishLocalMatch();
        return;
      }

      if (phase === 'countdown' || phase === 'waiting') {
        if (remaining < LATE_JOIN_MIN_REMAINING_MS && phase === 'waiting') {
          phase = 'spectating';
          game?.setFrozen(true);
          updateCountdownOverlay('SPECTATING');
        } else {
          phase = 'playing';
          game?.setFrozen(false);
          if (!silent) {
            updateCountdownOverlay('GO!');
            setTimeout(() => {
              if (phase === 'playing') updateCountdownOverlay('');
            }, 650);
          } else {
            updateCountdownOverlay('');
          }
        }
        renderBanner();
      }

      updateTimerDisplay(remaining);
    };

    tick();
    if (phase !== 'finished') {
      clockInterval = setInterval(tick, 150);
    }
  }

  function resetRoundBoard(seed) {
    currentSeed = seed;
    liveStats = new Map();
    finishRecords = new Map();
    finishSentForRound = 0;
    clearScoreThrottle();
    if (resultsModalEl) resultsModalEl.hidden = true;

    launchSeededGame({
      settings: roomSettings,
      seed: currentSeed,
      mode,
      onClear: handleLocalClear,
    });

    const game = getGame();
    game?.setFrozen(true);
    updateTimerDisplay(durationSec * 1000);
    renderRivals();
    renderBanner();
  }

  function teardownRoom() {
    clearClock();
    clearScoreThrottle();
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (flashTimer) {
      clearTimeout(flashTimer);
      flashTimer = null;
    }

    roomId = null;
    hostId = null;
    myUid = null;
    players = [];
    liveStats.clear();
    finishRecords.clear();
    phase = 'idle';
    round = 1;
    finishSentForRound = 0;
    replaying = false;

    if (bannerEl) bannerEl.hidden = true;
    if (rivalsEl) {
      rivalsEl.hidden = true;
      rivalsEl.replaceChildren();
    }
    if (timerCardEl) timerCardEl.hidden = true;
    if (toastEl) toastEl.hidden = true;
    if (countdownEl) countdownEl.hidden = true;
    if (resultsModalEl) resultsModalEl.hidden = true;
    boardWrapEl?.classList.remove('mp-attack-flash');

    const game = getGame();
    game?.setFrozen(false);
    setActive(false);
  }

  // ---- UI Button Handlers ----
  copyBtn?.addEventListener('click', async () => {
    audio?.sfx.playUiClick();
    const url = sdk.getShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      const prev = copyBtn.textContent;
      copyBtn.textContent = '✓ COPIED!';
      setTimeout(() => {
        if (copyBtn) copyBtn.textContent = prev;
      }, 1500);
    } catch {
      showToast('Copy failed — use browser address bar', 'info');
    }
  });

  startMatchBtn?.addEventListener('click', async () => {
    if (!active || !isHost() || phase !== 'waiting') return;
    await audio?.unlockAndStartMusic();
    audio?.sfx.playUiClick();
    const startAt = Date.now() + COUNTDOWN_MS;
    sdk.send(
      'match:start',
      {
        round,
        startAt,
        durationSec,
      },
      { claimKey: `start:${round}` }
    );
  });

  rematchBtn?.addEventListener('click', async () => {
    if (!active || !isHost()) return;
    await audio?.unlockAndStartMusic();
    audio?.sfx.playUiClick();
    const nextRound = round + 1;
    const nextSeed = generateSeed();
    const startAt = Date.now() + COUNTDOWN_MS;
    sdk.send(
      'match:rematch',
      {
        round: nextRound,
        seed: nextSeed,
        startAt,
        durationSec,
      },
      { claimKey: `rematch:${nextRound}` }
    );
  });

  leaveResultsBtn?.addEventListener('click', () => {
    audio?.sfx.playUiClick();
    sdk.leaveRoom();
    returnToMenu?.();
  });

  // ---- Register with shared CognotikMultiplayer SDK ----
  sdk.registerGame({
    gameId: 'number-crush',
    modes: [
      { id: 'vs-attack', label: 'VS Attack (2m)', minPlayers: 2, maxPlayers: 6, turnMode: false },
      {
        id: 'sprint',
        label: 'Seeded Sprint (90s)',
        minPlayers: 2,
        maxPlayers: 8,
        turnMode: false,
      },
    ],
    getSettings: (modeId) => {
      const s = readFormState();
      return {
        classic: s.classic,
        rule: s.rule,
        target: s.target,
        cols: s.cols,
        rows: s.rows,
        valMin: s.valMin,
        valMax: s.valMax,
        minSelection: s.minSelection,
        maxSelection: s.maxSelection,
        straightLine: s.straightLine,
        suppressZero: s.suppressZero,
        durationSec: defaultDurationForMode(modeId),
      };
    },
    applyRoomConfig: (cfg) => {
      roomId = cfg.roomId;
      mode = cfg.mode || 'vs-attack';
      hostId = cfg.hostId || null;
      myUid = cfg.myUid || null;
      players = Array.isArray(cfg.players) ? cfg.players.slice() : [];
      roomSettings = cfg.settings || {};
      durationSec = Number(roomSettings.durationSec || defaultDurationForMode(mode));
      round = 1;
      phase = 'waiting';
      replaying = true;

      setActive(true);

      const localForm = readFormState();
      applyStateToForm({
        ...localForm,
        ...roomSettings,
        size: localForm.size, // Keep client-local tile pixel size
      });

      resetRoundBoard(cfg.seed ?? 1);
    },
    onReplayEnd: () => {
      replaying = false;
      renderBanner();
      renderRivals();
      if (phase === 'finished') {
        renderResultsModal();
      }
    },
    onPresence: (info) => {
      const nextPlayers = Array.isArray(info) ? info : info?.players;
      if (Array.isArray(nextPlayers)) {
        players = nextPlayers.slice();
      }
      renderBanner();
      renderRivals();
      if (phase === 'finished') {
        renderResultsModal();
      }
    },
    onEvent: (ev) => {
      if (!active || !ev) return;

      if (ev.type === 'match:start') {
        startMatchClock(ev.payload, { silent: Boolean(ev.replayed) });
        return;
      }

      if (ev.type === 'match:rematch') {
        const p = ev.payload || {};
        const nextRound = Number(p.round || round + 1);
        if (nextRound <= round && phase !== 'finished') return;
        round = nextRound;
        durationSec = Number(p.durationSec || durationSec);
        phase = 'waiting';
        resetRoundBoard(p.seed ?? generateSeed());
        if (p.startAt) {
          startMatchClock(
            { round, startAt: p.startAt, durationSec },
            { silent: Boolean(ev.replayed) }
          );
        }
        return;
      }

      if (ev.type === 'score:update') {
        const p = ev.payload || {};
        liveStats.set(ev.senderId, {
          score: Number(p.score || 0),
          combo: Number(p.combo || 0),
          clears: Number(p.clears || 0),
          locked: Number(p.locked || 0),
        });
        renderRivals();
        return;
      }

      if (ev.type === 'attack:lock_tiles') {
        if (mode !== 'vs-attack') return;
        if (ev.senderId === myUid) return;
        if (ev.targetId && ev.targetId !== myUid) return;
        if (ev.replayed || replaying) return;
        if (typeof ev.ts === 'number' && Date.now() - ev.ts > ATTACK_STALE_MS) return;
        if (phase !== 'playing') return;

        const game = getGame();
        if (!game) return;
        const sender = playerName(ev.senderId);
        const count = Math.max(1, Math.min(3, Number(ev.payload?.count || 1)));
        const res = game.applyLockAttack(count, sender);
        flashBoardAttack();
        showToast(
          res.lockedApplied > 0
            ? `⚡ ${sender} locked ${res.lockedApplied} tile${res.lockedApplied > 1 ? 's' : ''}!`
            : `⚡ ${sender} reinforced your locks!`,
          'incoming'
        );
        const stats = game.getStats();
        flushScoreUpdate({
          score: stats.score,
          combo: stats.combo,
          clears: stats.clears,
          locked: stats.locked,
        });
        return;
      }

      if (ev.type === 'match:finish') {
        const p = ev.payload || {};
        if (p.round && Number(p.round) !== round) return;
        finishRecords.set(ev.senderId, {
          score: Number(p.score || 0),
          clears: Number(p.clears || 0),
          maxCombo: Number(p.maxCombo || 1),
          seq: typeof ev.seq === 'number' ? ev.seq : Number.MAX_SAFE_INTEGER,
        });
        liveStats.set(ev.senderId, {
          score: Number(p.score || 0),
          combo: Number(p.maxCombo || 1),
          clears: Number(p.clears || 0),
          locked: 0,
        });
        renderRivals();
        if (phase === 'finished') {
          renderResultsModal();
        }
      }
    },
    onDisconnect: () => {
      if (active) {
        showToast('Connection lost — reconnecting…', 'info');
      }
    },
    onRoomClosed: (payload) => {
      showToast(`Room closed (${payload?.reason || 'ended'})`, 'info');
      teardownRoom();
    },
    onLeave: () => {
      teardownRoom();
    },
    onError: (payload) => {
      if (payload?.code) {
        showToast(`Room notice: ${String(payload.code).replace(/_/g, ' ')}`, 'info');
      }
    },
  });

  return {
    isActive: () => active,
    leave: () => sdk.leaveRoom(),
  };
}
