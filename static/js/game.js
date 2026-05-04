/**
 * Управление игровым состоянием одного уровня.
 */
const Game = (() => {
  let state = null; // + moveCount (ходы по шестиугольникам), rotationCount, moveChargedForPivot

  function isActive() { return state !== null; }

  function getState() { return state; }

  async function start(levelId) {
    const res = await Api.start(levelId);
    if (!res.ok) throw new Error('Ошибка старта');
    state = {
      levelId,
      boardSize: res.boardSize,
      palette: res.palette,
      target: res.target,
      current: { ...res.current },
      geometry: res.geometry,
      optimalMoves: res.optimalMoves,
      moveCount: 0,
      rotationCount: 0,
      /** pivot, за который уже засчитан ход (несколько вращений подряд — один ход) */
      moveChargedForPivot: null,
      moveHistory: [],
      startTime: Date.now(),
      selectedPivot: null,
      animating: false,
    };
    return state;
  }

  function selectPivot(pivotStr) {
    if (!state || state.animating) return;
    const prev = state.selectedPivot;
    // Перешли на другой шестиугольник — следующее вращение снова может быть новым ходом
    if (prev && pivotStr && prev !== pivotStr) {
      state.moveChargedForPivot = null;
    }
    state.selectedPivot = pivotStr;
  }

  function clearSelection() {
    if (!state) return;
    state.selectedPivot = null;
  }

  async function doRotate(direction, afterAnimate) {
    if (!state || !state.selectedPivot || state.animating) return false;
    const [pp, pq] = HexGeo.parsePivotId(state.selectedPivot);
    const ringIds = state.geometry.pivotRings[state.selectedPivot];
    if (!ringIds) return false;

    const fit = Renderer.fitBoard(
      document.getElementById('game-canvas'), state.boardSize
    );
    const pivotPx = HexGeo.pivotToPixel(pp, pq, fit.scale, fit.cx, fit.cy);

    state.animating = true;

    await Renderer.animateRotation(
      document.getElementById('game-canvas'),
      state.geometry.triangles,
      state.current,
      state.palette,
      ringIds,
      pivotPx,
      direction,
      state.boardSize,
    );

    state.moveHistory.push({ pivot: state.selectedPivot, direction });
    HexGeo.rotateColors(state.current, pp, pq, direction);
    if (state.moveChargedForPivot !== state.selectedPivot) {
      state.moveCount++;
      state.moveChargedForPivot = state.selectedPivot;
    }
    state.rotationCount++;
    state.animating = false;

    if (afterAnimate) afterAnimate();

    if (HexGeo.checkSolved(state.current, state.target)) {
      return 'solved';
    }
    return true;
  }

  async function reportComplete() {
    if (!state) return;
    const elapsed = (Date.now() - state.startTime) / 1000;
    await Api.complete(state.levelId, state.moveCount, elapsed, state.moveHistory);
  }

  function reset() {
    state = null;
  }

  return { isActive, getState, start, selectPivot, clearSelection, doRotate, reportComplete, reset };
})();
