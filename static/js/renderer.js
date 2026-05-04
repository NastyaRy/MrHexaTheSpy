/**
 * Canvas-рендерер игрового поля и мини-карты цели.
 */
const Renderer = (() => {
  const GRID_STROKE = 'rgba(255,255,255,0.12)';
  const HIGHLIGHT_STROKE = '#22d3ee';
  const HIGHLIGHT_GLOW   = 'rgba(34,211,238,0.25)';

  /**
   * Вычислить scale и center для вписывания поля в canvas.
   * Возвращает { scale, cx, cy }.
   */
  function fitBoard(canvas, boardSize) {
    const S = boardSize - 1;
    if (S <= 0) return { scale: 40, cx: canvas.width / 2, cy: canvas.height / 2 };

    const w = canvas.width;
    const h = canvas.height;

    // Bounding box поля в решёточных координатах:
    // x от -(S) до S, y от -S*√3/2 до S*√3/2
    // Но нужно учесть смещение: вершины от -S до S по p, от -S до S по q
    // min x = -S + (-S)*0.5 = -1.5*S, max x = S + S*0.5 = 1.5*S (при p+q = S...-S)
    // Реальный range x: vertex (-S, S) → x = -S + S*0.5 = -S/2
    //                   vertex (S, -S) → x = S + (-S)*0.5 = S/2
    //   Нет, max x = vertex (S, 0) → S, min x = vertex (-S, 0) → -S
    //   Или vertex (0, S) → S/2, vertex (0, -S) → -S/2
    // Вычислю bbox вершин напрямую
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let q = -S; q <= S; q++) {
      for (let p = -S; p <= S; p++) {
        if (Math.abs(p + q) > S) continue;
        const x = p + q * 0.5;
        const y = q * HexGeo.SQRT3 / 2;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
    // Добавляем полтрегольника по краям для полного покрытия
    minX -= 0.5; maxX += 0.5;
    minY -= HexGeo.SQRT3 / 6; maxY += HexGeo.SQRT3 / 6;

    const boardW = maxX - minX;
    const boardH = maxY - minY;
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const padding = 0.88;
    const scaleX = (w * padding) / boardW;
    const scaleY = (h * padding) / boardH;
    const scale = Math.min(scaleX, scaleY);

    // cx, cy — пиксельная позиция решёточной точки (0,0)
    const cx = w / 2 - midX * scale;
    const cy = h / 2 - midY * scale;
    return { scale, cx, cy };
  }

  /**
   * Отрисовка одного треугольника.
   */
  function drawTriangle(ctx, p, q, orient, color, scale, cx, cy) {
    const verts = HexGeo.triangleVerticesPx(p, q, orient, scale, cx, cy);
    ctx.beginPath();
    ctx.moveTo(verts[0][0], verts[0][1]);
    ctx.lineTo(verts[1][0], verts[1][1]);
    ctx.lineTo(verts[2][0], verts[2][1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = GRID_STROKE;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /**
   * Подсветка группы из 6 треугольников (выбранный pivot).
   */
  function drawHighlight(ctx, ringTriIds, scale, cx, cy) {
    ctx.save();
    ctx.shadowColor = HIGHLIGHT_GLOW;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = HIGHLIGHT_STROKE;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';

    // Собираем внешний контур группы
    for (const tid of ringTriIds) {
      const [p, q, o] = HexGeo.parseTriId(tid);
      const verts = HexGeo.triangleVerticesPx(p, q, o, scale, cx, cy);
      ctx.beginPath();
      ctx.moveTo(verts[0][0], verts[0][1]);
      ctx.lineTo(verts[1][0], verts[1][1]);
      ctx.lineTo(verts[2][0], verts[2][1]);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Полная отрисовка поля.
   * fit = {scale, cx, cy} — результат fitBoard.
   */
  function renderBoard(canvas, triangleIds, colorMap, palette, fit) {
    const ctx = canvas.getContext('2d');
    const { scale, cx, cy } = fit;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const tid of triangleIds) {
      const [p, q, o] = HexGeo.parseTriId(tid);
      const colorIdx = colorMap[tid] ?? 0;
      drawTriangle(ctx, p, q, o, palette[colorIdx] || '#333', scale, cx, cy);
    }
  }

  /**
   * Отрисовка мини-карты цели (маленький canvas).
   */
  function renderTarget(canvas, triangleIds, targetMap, palette, boardSize) {
    const fit = fitBoard(canvas, boardSize);
    renderBoard(canvas, triangleIds, targetMap, palette, fit);
  }

  /**
   * Анимация вращения: поворот группы из 6 треугольников на 60°.
   * Возвращает Promise, разрешающийся по окончании анимации.
   */
  function animateRotation(mainCanvas, triangleIds, colorMap, palette,
                            ringTriIds, pivotPx, direction, boardSize) {
    return new Promise(resolve => {
      const duration = 180; // мс
      const startTime = performance.now();
      const fit = fitBoard(mainCanvas, boardSize);
      const { scale, cx, cy } = fit;
      const ctx = mainCanvas.getContext('2d');
      const angle60 = (Math.PI / 3) * direction;

      // Сохраняем цвета вращаемых треугольников
      const ringSet = new Set(ringTriIds);
      const pivotX = pivotPx[0], pivotY = pivotPx[1];

      function frame(now) {
        const t = Math.min((now - startTime) / duration, 1);
        const eased = t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t+2, 2)/2;
        const currentAngle = angle60 * eased;

        ctx.clearRect(0, 0, mainCanvas.width, mainCanvas.height);

        // Статичные треугольники
        for (const tid of triangleIds) {
          if (ringSet.has(tid)) continue;
          const [p, q, o] = HexGeo.parseTriId(tid);
          drawTriangle(ctx, p, q, o, palette[colorMap[tid] ?? 0], scale, cx, cy);
        }

        // Вращаемые треугольники
        ctx.save();
        ctx.translate(pivotX, pivotY);
        ctx.rotate(currentAngle);
        ctx.translate(-pivotX, -pivotY);
        for (const tid of ringTriIds) {
          const [p, q, o] = HexGeo.parseTriId(tid);
          drawTriangle(ctx, p, q, o, palette[colorMap[tid] ?? 0], scale, cx, cy);
        }
        ctx.restore();

        if (t < 1) {
          requestAnimationFrame(frame);
        } else {
          resolve();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  return {
    fitBoard,
    renderBoard,
    renderTarget,
    drawHighlight,
    animateRotation,
  };
})();
