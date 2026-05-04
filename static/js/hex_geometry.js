/**
 * Геометрия треугольной сетки — зеркало серверного hex_geometry.py.
 *
 * Экспортируется через глобальный объект HexGeo.
 */
const HexGeo = (() => {
  const SQRT3   = Math.sqrt(3);
  const SQRT3_2 = SQRT3 / 2;

  function latticeSide(boardSize) { return boardSize - 1; }

  function vertexValid(p, q, S) {
    return Math.abs(p) <= S && Math.abs(q) <= S && Math.abs(p + q) <= S;
  }

  /* ── перечисление ─────────────────────────────────────────── */

  function enumerateTriangles(boardSize) {
    const S = latticeSide(boardSize);
    const out = [];
    for (let q = -S; q < S; q++) {
      for (let p = -S; p < S; p++) {
        if (vertexValid(p, q, S) && vertexValid(p+1, q, S) && vertexValid(p, q+1, S))
          out.push([p, q, 'u']);
        if (vertexValid(p+1, q, S) && vertexValid(p+1, q+1, S) && vertexValid(p, q+1, S))
          out.push([p, q, 'd']);
      }
    }
    return out;
  }

  function enumeratePivots(boardSize) {
    const S = latticeSide(boardSize);
    const R = S - 1;
    if (R < 0) return [];
    const out = [];
    for (let q = -R; q <= R; q++)
      for (let p = -R; p <= R; p++)
        if (Math.abs(p + q) <= R)
          out.push([p, q]);
    return out;
  }

  /* ── идентификаторы ───────────────────────────────────────── */

  function triId(p, q, o) { return `t_${p}_${q}_${o}`; }

  function pivotId(p, q) { return `p_${p}_${q}`; }

  function parseTriId(tid) {
    const [, sp, sq, o] = tid.split('_');
    return [+sp, +sq, o];
  }

  function parsePivotId(pid) {
    const [, sp, sq] = pid.split('_');
    return [+sp, +sq];
  }

  /* ── кольцо вращения (CW от 12 часов) ────────────────────── */

  function getPivotRing(p, q) {
    return [
      [p,     q - 1, 'u'],
      [p,     q - 1, 'd'],
      [p,     q,     'u'],
      [p - 1, q,     'd'],
      [p - 1, q,     'u'],
      [p - 1, q - 1, 'd'],
    ];
  }

  /* ── пиксельные координаты (canvas: y↓) ──────────────────── */

  function vertexToPixel(p, q, scale, cx, cy) {
    return [
      cx + (p + q * 0.5) * scale,
      cy + q * SQRT3_2 * scale,
    ];
  }

  function triangleVerticesPx(p, q, orient, scale, cx, cy) {
    if (orient === 'u') {
      return [
        vertexToPixel(p, q, scale, cx, cy),
        vertexToPixel(p + 1, q, scale, cx, cy),
        vertexToPixel(p, q + 1, scale, cx, cy),
      ];
    }
    return [
      vertexToPixel(p + 1, q, scale, cx, cy),
      vertexToPixel(p + 1, q + 1, scale, cx, cy),
      vertexToPixel(p, q + 1, scale, cx, cy),
    ];
  }

  function triangleCenterPx(p, q, orient, scale, cx, cy) {
    const verts = triangleVerticesPx(p, q, orient, scale, cx, cy);
    return [
      (verts[0][0] + verts[1][0] + verts[2][0]) / 3,
      (verts[0][1] + verts[1][1] + verts[2][1]) / 3,
    ];
  }

  function pivotToPixel(p, q, scale, cx, cy) {
    return vertexToPixel(p, q, scale, cx, cy);
  }

  function pixelToNearestPivot(x, y, pivots, scale, cx, cy, maxFactor) {
    maxFactor = maxFactor || 0.75;
    let best = null, bestD2 = Infinity;
    for (const pv of pivots) {
      const [pp, pq] = parsePivotId(pv);
      const [px, py] = pivotToPixel(pp, pq, scale, cx, cy);
      const d2 = (x - px) ** 2 + (y - py) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = pv; }
    }
    if (bestD2 > (maxFactor * scale) ** 2) return null;
    return best;
  }

  /* ── игровая логика (rotate / check) ──────────────────────── */

  function rotateColors(colorMap, pivotP, pivotQ, direction) {
    const ring = getPivotRing(pivotP, pivotQ);
    const ids = ring.map(t => triId(...t));
    const colors = ids.map(id => colorMap[id]);
    let rotated;
    if (direction === 1) {
      rotated = [colors[5], ...colors.slice(0, 5)];
    } else {
      rotated = [...colors.slice(1), colors[0]];
    }
    ids.forEach((id, i) => { colorMap[id] = rotated[i]; });
    return colorMap;
  }

  function checkSolved(current, target) {
    for (const k in target) {
      if (current[k] !== target[k]) return false;
    }
    return true;
  }

  function countCorrect(current, target) {
    let n = 0;
    for (const k in target) {
      if (current[k] === target[k]) n++;
    }
    return n;
  }

  /* ── сборка геометрии (зеркало серверного build_board_data) ── */

  function buildBoardData(boardSize) {
    const tris = enumerateTriangles(boardSize);
    const pivots = enumeratePivots(boardSize);
    const pivotRings = {};
    for (const pv of pivots) {
      const ring = getPivotRing(pv[0], pv[1]);
      pivotRings[pivotId(pv[0], pv[1])] = ring.map(t => triId(...t));
    }
    return {
      triangles: tris.map(t => triId(...t)),
      pivots: pivots.map(pv => pivotId(pv[0], pv[1])),
      pivotRings,
    };
  }

  /* ── публичный API ────────────────────────────────────────── */

  return {
    enumerateTriangles,
    enumeratePivots,
    triId,
    pivotId,
    parseTriId,
    parsePivotId,
    getPivotRing,
    vertexToPixel,
    triangleVerticesPx,
    triangleCenterPx,
    pivotToPixel,
    pixelToNearestPivot,
    buildBoardData,
    rotateColors,
    checkSolved,
    countCorrect,
    SQRT3,
  };
})();
