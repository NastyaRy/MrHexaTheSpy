/**
 * Точка входа SPA: роутинг экранов, обработка ввода, i18n.
 */
const App = (() => {
  /* ── утилиты DOM ────────────────────────────────────────────── */

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);
  const show = (id) => { $(id).classList.remove('hidden'); };
  const hide = (id) => { $(id).classList.add('hidden'); };

  const screens = ['#screen-login', '#screen-register', '#screen-verify-sent', '#screen-menu', '#screen-game', '#screen-records', '#screen-profile', '#screen-win'];
  function showScreen(id) {
    screens.forEach(s => hide(s));
    show(id);
  }

  /* ── i18n: обновление текстов через data-атрибуты ─────────── */

  function populateLangSelect(selectEl) {
    selectEl.innerHTML = '';
    const langs = I18n.getLangs();
    for (const [code, meta] of Object.entries(langs)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = `${meta.flag} ${meta.label}`;
      if (code === I18n.getLang()) opt.selected = true;
      selectEl.appendChild(opt);
    }
  }

  function initAllLangSelects() {
    for (const sel of $$('.lang-select:not(#profile-lang)')) {
      populateLangSelect(sel);
    }
  }

  function applyI18n() {
    for (const el of $$('[data-i18n]')) {
      el.textContent = I18n.t(el.dataset.i18n);
    }
    for (const el of $$('[data-i18n-placeholder]')) {
      el.placeholder = I18n.t(el.dataset.i18nPlaceholder);
    }
    for (const el of $$('[data-i18n-title]')) {
      el.title = I18n.t(el.dataset.i18nTitle);
    }
    for (const sel of $$('.lang-select:not(#profile-lang)')) {
      sel.value = I18n.getLang();
    }
  }

  function handleLangChange(e) {
    I18n.setLang(e.target.value);
    applyI18n();
    initAllLangSelects();
    // если открыто меню — перерисовать карточки
    if (!$('#screen-menu').classList.contains('hidden')) {
      loadMenu();
    }
  }

  /* ── экран входа ────────────────────────────────────────────── */

  async function tryAutoLogin() {
    try {
      const res = await Api.me();
      if (res.ok) {
        $('#user-name').textContent = res.user.display_name;
        I18n.init(res.user.lang);
        applyI18n();
        initAllLangSelects();
        await loadMenu();
        return;
      }
    } catch {}
    I18n.init();
    applyI18n();
    initAllLangSelects();
    showScreen('#screen-login');
  }

  async function handleLogin(e) {
    e.preventDefault();
    const user = $('#inp-user').value.trim();
    const pass = $('#inp-pass').value;
    try {
      const { status, data } = await Api.loginRaw(user, pass);
      if (status === 403) {
        $('#login-error').textContent = I18n.t('login_not_verified');
        return;
      }
      if (status !== 200 || !data.ok) {
        $('#login-error').textContent = I18n.t('login_error');
        return;
      }
      $('#login-error').textContent = '';
      $('#user-name').textContent = data.user.displayName;
      I18n.init(data.user.lang);
      applyI18n();
      initAllLangSelects();
      await loadMenu();
    } catch {
      $('#login-error').textContent = I18n.t('login_error');
    }
  }

  /* ── регистрация ───────────────────────────────────────────────── */

  async function handleRegister(e) {
    e.preventDefault();
    const username = $('#reg-username').value.trim();
    const email = $('#reg-email').value.trim();
    const displayName = $('#reg-display-name').value.trim();
    const pw = $('#reg-password').value;
    const pw2 = $('#reg-password2').value;

    if (pw !== pw2) {
      $('#reg-error').textContent = I18n.t('reg_error_passwords_mismatch');
      return;
    }

    const { status, data } = await Api.register(username, email, pw, displayName);
    if (status === 409) {
      const detail = (data && data.detail) || '';
      if (detail === 'USERNAME_TAKEN') {
        $('#reg-error').textContent = I18n.t('reg_error_username_taken');
      } else if (detail === 'EMAIL_TAKEN') {
        $('#reg-error').textContent = I18n.t('reg_error_email_taken');
      } else {
        $('#reg-error').textContent = detail;
      }
      return;
    }
    if (status === 400) {
      const detail = (data && data.detail) || '';
      if (detail === 'USERNAME_TOO_SHORT') {
        $('#reg-error').textContent = I18n.t('reg_error_username_short');
      } else if (detail === 'PASSWORD_TOO_SHORT') {
        $('#reg-error').textContent = I18n.t('reg_error_password_short');
      } else if (detail === 'INVALID_EMAIL') {
        $('#reg-error').textContent = I18n.t('reg_error_invalid_email');
      } else {
        $('#reg-error').textContent = detail;
      }
      return;
    }
    if (status !== 200) {
      $('#reg-error').textContent = I18n.t('reg_error_generic');
      return;
    }

    $('#verify-email-addr').textContent = email;
    showScreen('#screen-verify-sent');
  }

  /* ── экран меню ─────────────────────────────────────────────── */

  let allLevels = [];
  let menuPage = 1;
  const PAGE_SIZE = 12;

  const DIFF_BADGE = {
    training:     { label: 'UNCLASSIFIED', color: '#22d3ee' },
    beginner:     { label: 'CONFIDENTIAL', color: '#eab308' },
    intermediate: { label: 'SECRET',       color: '#f97316' },
    advanced:     { label: 'TOP SECRET',   color: '#ef4444' },
    expert:       { label: 'ULTRA',        color: '#d946ef' },
  };

  function filterLevels() {
    const diff = $('#filter-difficulty').value;
    const status = $('#filter-status').value;
    const search = ($('#filter-search').value || '').toLowerCase().trim();
    return allLevels.filter(lv => {
      if (diff && lv.difficulty !== diff) return false;
      if (status === 'completed' && !lv.completed) return false;
      if (status === 'not_completed' && lv.completed) return false;
      if (search && !lv.name.toLowerCase().includes(search)) return false;
      return true;
    });
  }

  function renderPage() {
    const filtered = filterLevels();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (menuPage > totalPages) menuPage = totalPages;
    const start = (menuPage - 1) * PAGE_SIZE;
    const page = filtered.slice(start, start + PAGE_SIZE);

    const list = $('#level-list');
    list.innerHTML = '';

    for (const lv of page) {
      const badge = DIFF_BADGE[lv.difficulty] || DIFF_BADGE.training;
      const diff = I18n.t('diff_' + lv.difficulty);
      const stars = lv.completed
        ? (lv.bestMoves <= lv.optimalMoves ? '★★★' : lv.bestMoves <= lv.optimalMoves * 1.5 ? '★★☆' : '★☆☆')
        : '☆☆☆';

      const card = document.createElement('button');
      card.className = 'level-card' + (lv.completed ? ' completed' : '');
      card.innerHTML = `
        <div class="card-header">
          <span class="card-class" style="--cls-color:${badge.color}">${badge.label}</span>
          <span class="card-id">#${String(lv.id).padStart(2,'0')}</span>
        </div>
        <div class="card-body">
          <div class="card-hex">⬡</div>
          <div class="card-info">
            <span class="card-name">${lv.name}</span>
            <span class="card-diff">${diff}</span>
          </div>
        </div>
        <div class="card-stats">
          <div class="card-stat"><span class="card-stat-label">${I18n.t('card_field')}</span><span class="card-stat-val">N=${lv.boardSize}</span></div>
          <div class="card-stat"><span class="card-stat-label">Pivots</span><span class="card-stat-val">${lv.pivotCount}</span></div>
          <div class="card-stat"><span class="card-stat-label">${I18n.t('card_colors')}</span><span class="card-stat-val">${lv.colorCount}</span></div>
          <div class="card-stat"><span class="card-stat-label">Par</span><span class="card-stat-val">${lv.optimalMoves}</span></div>
        </div>
        <div class="card-footer">
          <span class="card-stars">${stars}</span>
          ${lv.bestMoves ? `<span class="card-best">${I18n.t('menu_record')}: ${lv.bestMoves}</span>` : '<span class="card-best">—</span>'}
        </div>
      `;
      card.addEventListener('click', () => startLevel(lv.id));
      list.appendChild(card);
    }

    $('#page-info').textContent = `${menuPage} / ${totalPages}`;
    $('#btn-page-prev').disabled = menuPage <= 1;
    $('#btn-page-next').disabled = menuPage >= totalPages;
  }

  function onFilterChange() {
    menuPage = 1;
    renderPage();
  }

  async function loadMenu() {
    showScreen('#screen-menu');
    const res = await Api.levels();
    allLevels = res.levels || [];
    menuPage = 1;
    renderPage();
  }

  /* ── экран игры ─────────────────────────────────────────────── */

  let gameCanvas, targetCanvas;

  async function startLevel(levelId) {
    showScreen('#screen-game');
    gameCanvas = $('#game-canvas');
    targetCanvas = $('#target-canvas');

    resizeCanvases();

    const st = await Game.start(levelId);
    $('#level-title').textContent = st.palette ? `Level ${levelId}` : '';

    renderAll();
    renderTargetMini();
    updateHud();
  }

  function resizeCanvases() {
    const container = $('#game-area');
    const w = container.clientWidth;
    const h = container.clientHeight;
    gameCanvas.width = w;
    gameCanvas.height = h;

    targetCanvas.width = 160;
    targetCanvas.height = 160;
  }

  function renderAll() {
    const st = Game.getState();
    if (!st) return;
    const fit = Renderer.fitBoard(gameCanvas, st.boardSize);
    Renderer.renderBoard(gameCanvas, st.geometry.triangles, st.current, st.palette, fit);
    if (st.selectedPivot) {
      const ringIds = st.geometry.pivotRings[st.selectedPivot];
      if (ringIds) Renderer.drawHighlight(gameCanvas.getContext('2d'), ringIds, fit.scale, fit.cx, fit.cy);
    }
  }

  function renderTargetMini() {
    const st = Game.getState();
    if (!st) return;
    Renderer.renderTarget(targetCanvas, st.geometry.triangles, st.target, st.palette, st.boardSize);
  }

  function updateHud() {
    const st = Game.getState();
    if (!st) return;
    const correct = HexGeo.countCorrect(st.current, st.target);
    const total = st.geometry.triangles.length;
    $('#move-count').textContent = st.moveCount;
    $('#rotation-count').textContent = st.rotationCount;
    $('#par-count').textContent = st.optimalMoves;
    $('#correct-count').textContent = `${correct}/${total}`;
  }

  /* ── ввод: клик и клавиши ───────────────────────────────────── */

  function handleCanvasClick(e) {
    const st = Game.getState();
    if (!st || st.animating) return;
    const rect = gameCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const fit = Renderer.fitBoard(gameCanvas, st.boardSize);
    const pv = HexGeo.pixelToNearestPivot(x, y, st.geometry.pivots, fit.scale, fit.cx, fit.cy);
    if (pv) {
      Game.selectPivot(pv);
    } else {
      Game.clearSelection();
    }
    renderAll();
  }

  async function handleRotate(direction) {
    const result = await Game.doRotate(direction, () => {
      renderAll();
      updateHud();
    });
    if (result === 'solved') {
      await Game.reportComplete();
      showWin();
    }
  }

  function handleKeyDown(e) {
    if (!Game.isActive()) return;
    if (e.key === 'q' || e.key === 'Q' || e.key === 'й' || e.key === 'Й') {
      handleRotate(-1);
    } else if (e.key === 'e' || e.key === 'E' || e.key === 'у' || e.key === 'У') {
      handleRotate(1);
    }
  }

  /* ── победа ─────────────────────────────────────────────────── */

  function showWin() {
    const st = Game.getState();
    $('#win-moves').textContent = st.moveCount;
    $('#win-rotations').textContent = st.rotationCount;
    $('#win-par').textContent = st.optimalMoves;
    const elapsed = ((Date.now() - st.startTime) / 1000).toFixed(1);
    $('#win-time').textContent = `${elapsed}s`;
    showScreen('#screen-win');
  }

  /* ── рестарт / назад ────────────────────────────────────────── */

  async function handleRestart() {
    const st = Game.getState();
    if (!st) return;
    await startLevel(st.levelId);
  }

  function handleBack() {
    Game.reset();
    loadMenu();
  }

  /* ── профиль ─────────────────────────────────────────────────── */

  let returnFromProfile = null;

  async function openProfile() {
    returnFromProfile = '#screen-menu';
    showScreen('#screen-profile');

    const profileLang = $('#profile-lang');
    profileLang.innerHTML = '';
    const langs = I18n.getLangs();
    for (const [code, meta] of Object.entries(langs)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = `${meta.flag} ${meta.label}`;
      profileLang.appendChild(opt);
    }

    try {
      const res = await Api.profile();
      if (res.ok) {
        $('#profile-username').textContent = res.profile.username;
        $('#profile-display-name').textContent = res.profile.displayName;
        profileLang.value = res.profile.lang || I18n.getLang();
      }
    } catch {}
    $('#profile-status').textContent = '';
  }

  async function saveProfile() {
    const lang = $('#profile-lang').value;
    try {
      await Api.updateProfile({ lang });
      I18n.setLang(lang);
      applyI18n();
      initAllLangSelects();
      $('#profile-status').textContent = I18n.t('profile_saved');
      setTimeout(() => { $('#profile-status').textContent = ''; }, 2000);
    } catch (err) {
      $('#profile-status').textContent = err.message;
    }
  }

  /* ── рекорды ────────────────────────────────────────────────── */

  let recordsLevelId = null;
  let recordsMyOnly = false;

  async function openRecords(levelId) {
    recordsLevelId = levelId || (Game.getState() && Game.getState().levelId);
    if (!recordsLevelId) return;
    recordsMyOnly = false;
    showScreen('#screen-records');
    $('#records-title').textContent = `${I18n.t('rec_title')} ${recordsLevelId}`;
    setActiveTab('all');
    stopReplay();
    hide('#replay-zone');
    await loadRecords();
  }

  function setActiveTab(tab) {
    recordsMyOnly = tab === 'my';
    for (const btn of $$('.records-tabs .tab-btn')) {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    }
  }

  async function loadRecords() {
    const res = await Api.records(recordsLevelId, recordsMyOnly);
    const tbody = $('#records-tbody');
    const emptyEl = $('#records-empty');
    tbody.innerHTML = '';

    if (!res.records || res.records.length === 0) {
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');

    res.records.forEach((r, i) => {
      const tr = document.createElement('tr');
      if (r.isMine) tr.classList.add('mine');
      const timeStr = r.timeS.toFixed(1) + 's';
      const dateStr = r.createdAt ? r.createdAt.slice(0, 16).replace('T', ' ') : '';
      const replayBtn = r.isMine
        ? `<button class="btn-replay" data-run="${r.runId}">${I18n.t('rec_replay')}</button>`
        : '';
      tr.innerHTML = `
        <td>${i + 1}</td>
        <td>${r.displayName || r.username}</td>
        <td>${r.moves}</td>
        <td>${r.rotations}</td>
        <td>${timeStr}</td>
        <td>${dateStr}</td>
        <td>${replayBtn}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  /* ── replay ──────────────────────────────────────────────────── */

  let replayState = null;

  async function startReplay(runId) {
    stopReplay();
    const runRes = await Api.run(runId);
    if (!runRes.ok) return;

    const run = runRes.run;
    const lvlRes = await Api.level(run.levelId);
    if (!lvlRes.ok) return;

    const lvl = lvlRes.level;
    const board = HexGeo.buildBoardData(lvl.boardSize);
    const target = lvl.targetTriangles;

    const shuffled = { ...target };
    for (const m of lvl.shuffleMoves) {
      const [pp, pq] = HexGeo.parsePivotId(m.pivot);
      HexGeo.rotateColors(shuffled, pp, pq, m.turn);
    }

    replayState = {
      moves: run.movesJson,
      current: shuffled,
      target,
      palette: lvl.palette,
      boardSize: lvl.boardSize,
      geometry: {
        triangles: board.triangles,
        pivots: board.pivots,
        pivotRings: board.pivotRings,
      },
      idx: 0,
      timerId: null,
      playing: false,
    };

    show('#replay-zone');
    const canvas = $('#replay-canvas');
    canvas.width = 320;
    canvas.height = 320;

    $('#replay-step-num').textContent = '0';
    $('#replay-step-total').textContent = replayState.moves.length;
    $('#btn-replay-play').textContent = I18n.t('replay_play');

    renderReplayBoard();
  }

  function renderReplayBoard() {
    if (!replayState) return;
    const canvas = $('#replay-canvas');
    const fit = Renderer.fitBoard(canvas, replayState.boardSize);
    Renderer.renderBoard(canvas, replayState.geometry.triangles, replayState.current, replayState.palette, fit);
  }

  function getReplayDelay() {
    return parseInt($('#replay-speed').value, 10) || 500;
  }

  async function replayStep() {
    if (!replayState || replayState.idx >= replayState.moves.length) {
      stopReplay();
      return;
    }

    const move = replayState.moves[replayState.idx];
    const [pp, pq] = HexGeo.parsePivotId(move.pivot);

    const canvas = $('#replay-canvas');
    const fit = Renderer.fitBoard(canvas, replayState.boardSize);
    const pivotPx = HexGeo.pivotToPixel(pp, pq, fit.scale, fit.cx, fit.cy);
    const ringIds = replayState.geometry.pivotRings[move.pivot];

    if (ringIds) {
      await Renderer.animateRotation(
        canvas,
        replayState.geometry.triangles,
        replayState.current,
        replayState.palette,
        ringIds,
        pivotPx,
        move.direction,
        replayState.boardSize,
      );
    }

    HexGeo.rotateColors(replayState.current, pp, pq, move.direction);
    replayState.idx++;

    $('#replay-step-num').textContent = replayState.idx;
    renderReplayBoard();

    if (replayState.playing && replayState.idx < replayState.moves.length) {
      replayState.timerId = setTimeout(replayStep, getReplayDelay());
    } else if (replayState.idx >= replayState.moves.length) {
      replayState.playing = false;
      $('#btn-replay-play').textContent = I18n.t('replay_play');
    }
  }

  function toggleReplayPlay() {
    if (!replayState) return;

    if (replayState.playing) {
      replayState.playing = false;
      if (replayState.timerId) clearTimeout(replayState.timerId);
      replayState.timerId = null;
      $('#btn-replay-play').textContent = I18n.t('replay_play');
      return;
    }

    if (replayState.idx >= replayState.moves.length) {
      replayState.idx = 0;
      const lvlDataPromise = Api.level(recordsLevelId);
      lvlDataPromise.then(async (lvlRes) => {
        if (!lvlRes.ok || !replayState) return;
        const lvl = lvlRes.level;
        const shuffled = { ...lvl.targetTriangles };
        for (const m of lvl.shuffleMoves) {
          const [pp, pq] = HexGeo.parsePivotId(m.pivot);
          HexGeo.rotateColors(shuffled, pp, pq, m.turn);
        }
        replayState.current = shuffled;
        $('#replay-step-num').textContent = '0';
        renderReplayBoard();

        replayState.playing = true;
        $('#btn-replay-play').textContent = I18n.t('replay_pause_btn');
        replayState.timerId = setTimeout(replayStep, getReplayDelay());
      });
      return;
    }

    replayState.playing = true;
    $('#btn-replay-play').textContent = I18n.t('replay_pause_btn');
    replayState.timerId = setTimeout(replayStep, getReplayDelay());
  }

  function stopReplay() {
    if (replayState) {
      if (replayState.timerId) clearTimeout(replayState.timerId);
      replayState = null;
    }
    hide('#replay-zone');
  }

  /* ── инициализация ──────────────────────────────────────────── */

  function init() {
    $('#login-form').addEventListener('submit', handleLogin);
    $('#btn-rotate-ccw').addEventListener('click', () => handleRotate(-1));
    $('#btn-rotate-cw').addEventListener('click', () => handleRotate(1));
    $('#btn-restart').addEventListener('click', handleRestart);
    $('#btn-back').addEventListener('click', handleBack);
    $('#btn-win-menu').addEventListener('click', handleBack);
    $('#btn-win-retry').addEventListener('click', handleRestart);
    document.addEventListener('keydown', handleKeyDown);

    // Фильтры и пагинация
    $('#filter-difficulty').addEventListener('change', onFilterChange);
    $('#filter-status').addEventListener('change', onFilterChange);
    $('#filter-search').addEventListener('input', onFilterChange);
    $('#btn-page-prev').addEventListener('click', () => { menuPage--; renderPage(); });
    $('#btn-page-next').addEventListener('click', () => { menuPage++; renderPage(); });

    // Регистрация
    $('#register-form').addEventListener('submit', handleRegister);
    $('#link-to-register').addEventListener('click', (e) => {
      e.preventDefault();
      showScreen('#screen-register');
    });
    $('#link-to-login').addEventListener('click', (e) => {
      e.preventDefault();
      showScreen('#screen-login');
    });
    $('#link-verify-to-login').addEventListener('click', (e) => {
      e.preventDefault();
      showScreen('#screen-login');
    });

    // Профиль
    $('#btn-profile').addEventListener('click', openProfile);
    $('#btn-profile-back').addEventListener('click', () => {
      loadMenu();
    });
    $('#btn-profile-save').addEventListener('click', saveProfile);

    // Селекторы языка на всех экранах
    for (const sel of $$('.lang-select:not(#profile-lang)')) {
      sel.addEventListener('change', handleLangChange);
    }

    // Кнопка рекордов из sidebar
    $('#btn-records').addEventListener('click', () => openRecords());

    // Кнопка «К уровню» из экрана рекордов
    $('#btn-records-back').addEventListener('click', () => {
      stopReplay();
      showScreen('#screen-game');
    });

    // Табы рекордов
    for (const btn of $$('.records-tabs .tab-btn')) {
      btn.addEventListener('click', () => {
        setActiveTab(btn.dataset.tab);
        loadRecords();
      });
    }

    // Клик Replay в таблице (делегирование)
    $('#records-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-replay');
      if (btn) startReplay(parseInt(btn.dataset.run, 10));
    });

    // Replay controls
    $('#btn-replay-play').addEventListener('click', toggleReplayPlay);
    $('#btn-replay-stop').addEventListener('click', stopReplay);
    $('#replay-speed').addEventListener('input', () => {
      $('#replay-speed-val').textContent = $('#replay-speed').value;
    });

    // Клик по canvas
    document.addEventListener('click', (e) => {
      if (e.target.id === 'game-canvas') handleCanvasClick(e);
    });

    // Обработка ресайза
    window.addEventListener('resize', () => {
      if (Game.isActive()) {
        resizeCanvases();
        renderAll();
        renderTargetMini();
      }
    });

    // Logout
    const btnLogout = $('#btn-logout');
    if (btnLogout) btnLogout.addEventListener('click', async () => {
      await Api.logout();
      showScreen('#screen-login');
    });

    tryAutoLogin();
  }

  document.addEventListener('DOMContentLoaded', init);

  return { init };
})();
