"""
Геометрия треугольной сетки внутри правильного шестиугольника.

Координатная система — осевая (axial):
  Вершина (p, q) → пиксель ( p + q/2,  q·√3/2 ) × scale
  Треугольник (p, q, 'u') — вершиной вверх, вершины: (p,q), (p+1,q), (p,q+1)
  Треугольник (p, q, 'd') — вершиной вниз,  вершины: (p+1,q), (p+1,q+1), (p,q+1)

Поле размера N (из project-overview) = решёточный шестиугольник стороны S = N − 1.
"""

from __future__ import annotations

import math
from typing import List, Tuple, Optional, Dict

SQRT3 = math.sqrt(3)
SQRT3_2 = SQRT3 / 2
SQRT3_6 = SQRT3 / 6


# ── вспомогательные ──────────────────────────────────────────────

def _lattice_side(board_size: int) -> int:
    """Сторона решёточного шестиугольника по игровому размеру поля N."""
    return board_size - 1


def _vertex_valid(p: int, q: int, S: int) -> bool:
    return abs(p) <= S and abs(q) <= S and abs(p + q) <= S


# ── перечисление ─────────────────────────────────────────────────

def enumerate_triangles(board_size: int) -> List[Tuple[int, int, str]]:
    """Все треугольники поля размера N.  Возвращает [(p, q, orient), …]."""
    S = _lattice_side(board_size)
    result: list[tuple[int, int, str]] = []
    for q in range(-S, S):
        for p in range(-S, S):
            if (_vertex_valid(p, q, S)
                    and _vertex_valid(p + 1, q, S)
                    and _vertex_valid(p, q + 1, S)):
                result.append((p, q, 'u'))
            if (_vertex_valid(p + 1, q, S)
                    and _vertex_valid(p + 1, q + 1, S)
                    and _vertex_valid(p, q + 1, S)):
                result.append((p, q, 'd'))
    return result


def enumerate_pivots(board_size: int) -> List[Tuple[int, int]]:
    """Все допустимые точки вращения для поля размера N."""
    S = _lattice_side(board_size)
    R = S - 1
    if R < 0:
        return []
    return [
        (p, q)
        for q in range(-R, R + 1)
        for p in range(-R, R + 1)
        if abs(p + q) <= R
    ]


# ── идентификаторы ───────────────────────────────────────────────

def tri_id(p: int, q: int, orient: str) -> str:
    return f"t_{p}_{q}_{orient}"


def pivot_id(p: int, q: int) -> str:
    return f"p_{p}_{q}"


def parse_tri_id(tid: str) -> Tuple[int, int, str]:
    _, sp, sq, orient = tid.split('_')
    return int(sp), int(sq), orient


def parse_pivot_id(pid: str) -> Tuple[int, int]:
    _, sp, sq = pid.split('_')
    return int(sp), int(sq)


# ── кольцо вращения ──────────────────────────────────────────────

def get_pivot_ring(p: int, q: int) -> List[Tuple[int, int, str]]:
    """
    6 треугольников вокруг вершины (p,q).
    Порядок — по часовой стрелке, начиная с верхнего (12 часов).
    """
    return [
        (p,     q - 1, 'u'),   # 12 ч  — верх
        (p,     q - 1, 'd'),   #  2 ч  — верх-право
        (p,     q,     'u'),   #  4 ч  — низ-право
        (p - 1, q,     'd'),   #  6 ч  — низ
        (p - 1, q,     'u'),   #  8 ч  — низ-лево
        (p - 1, q - 1, 'd'),  # 10 ч  — верх-лево
    ]


# ── пиксельные координаты (canvas: y↓) ──────────────────────────

def vertex_to_pixel(p: int, q: int,
                    scale: float = 1.0,
                    cx: float = 0.0,
                    cy: float = 0.0) -> Tuple[float, float]:
    x = cx + (p + q * 0.5) * scale
    y = cy + q * SQRT3_2 * scale
    return x, y


def triangle_vertices_px(p: int, q: int, orient: str,
                          scale: float = 1.0,
                          cx: float = 0.0,
                          cy: float = 0.0) -> List[Tuple[float, float]]:
    """Три вершины треугольника в пикселях."""
    if orient == 'u':
        return [
            vertex_to_pixel(p, q, scale, cx, cy),
            vertex_to_pixel(p + 1, q, scale, cx, cy),
            vertex_to_pixel(p, q + 1, scale, cx, cy),
        ]
    return [
        vertex_to_pixel(p + 1, q, scale, cx, cy),
        vertex_to_pixel(p + 1, q + 1, scale, cx, cy),
        vertex_to_pixel(p, q + 1, scale, cx, cy),
    ]


def triangle_center_px(p: int, q: int, orient: str,
                        scale: float = 1.0,
                        cx: float = 0.0,
                        cy: float = 0.0) -> Tuple[float, float]:
    verts = triangle_vertices_px(p, q, orient, scale, cx, cy)
    return (
        sum(v[0] for v in verts) / 3,
        sum(v[1] for v in verts) / 3,
    )


def pivot_to_pixel(p: int, q: int,
                   scale: float = 1.0,
                   cx: float = 0.0,
                   cy: float = 0.0) -> Tuple[float, float]:
    return vertex_to_pixel(p, q, scale, cx, cy)


def pixel_to_nearest_pivot(
    x: float, y: float,
    board_size: int,
    scale: float = 1.0,
    cx: float = 0.0,
    cy: float = 0.0,
    max_radius_factor: float = 0.75,
) -> Optional[Tuple[int, int]]:
    """Ближайшая точка вращения к пиксельной позиции.  None если далеко."""
    pivots = enumerate_pivots(board_size)
    if not pivots:
        return None
    best: Optional[Tuple[int, int]] = None
    best_d2 = float('inf')
    for pv in pivots:
        px, py = pivot_to_pixel(pv[0], pv[1], scale, cx, cy)
        d2 = (x - px) ** 2 + (y - py) ** 2
        if d2 < best_d2:
            best_d2 = d2
            best = pv
    if best_d2 > (max_radius_factor * scale) ** 2:
        return None
    return best


# ── вспомогательные данные для уровня ────────────────────────────

def build_board_data(board_size: int) -> Dict:
    """Полный набор геометрии для одного поля."""
    tris = enumerate_triangles(board_size)
    pivots = enumerate_pivots(board_size)
    tri_index = {tri_id(*t): t for t in tris}
    pivot_rings = {}
    for pv in pivots:
        ring = get_pivot_ring(*pv)
        pivot_rings[pivot_id(*pv)] = [tri_id(*t) for t in ring]
    return {
        'boardSize': board_size,
        'triangleCount': len(tris),
        'pivotCount': len(pivots),
        'triangles': [tri_id(*t) for t in tris],
        'pivots': [pivot_id(*pv) for pv in pivots],
        'pivotRings': pivot_rings,
        'triIndex': tri_index,
    }
