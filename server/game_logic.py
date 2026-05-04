"""
Игровая логика: вращение, перемешивание, проверка победы.
"""

from __future__ import annotations

import copy
import random
from typing import Dict, List, Optional, Tuple

from server.hex_geometry import (
    enumerate_pivots,
    enumerate_triangles,
    get_pivot_ring,
    pivot_id,
    tri_id,
)


# ── состояние поля ───────────────────────────────────────────────

def make_color_map(board_size: int, default_color: int = 0) -> Dict[str, int]:
    """Карта цветов: tri_id → индекс палитры."""
    return {tri_id(*t): default_color for t in enumerate_triangles(board_size)}


def rotate(color_map: Dict[str, int],
           pivot_p: int, pivot_q: int,
           direction: int) -> Dict[str, int]:
    """
    Вращение группы вокруг pivot.
    direction = +1 → CW на 60°, −1 → CCW на 60°.
    Мутирует и возвращает color_map.
    """
    ring = get_pivot_ring(pivot_p, pivot_q)
    ids = [tri_id(*t) for t in ring]
    colors = [color_map[tid] for tid in ids]
    if direction == 1:
        # CW: каждый получает цвет предыдущего
        rotated = [colors[-1]] + colors[:-1]
    else:
        # CCW: каждый получает цвет следующего
        rotated = colors[1:] + [colors[0]]
    for tid, c in zip(ids, rotated):
        color_map[tid] = c
    return color_map


def shuffle_board(color_map: Dict[str, int],
                  board_size: int,
                  move_count: int,
                  rng: Optional[random.Random] = None,
                  ) -> List[Dict]:
    """
    Перемешивание поля случайными вращениями.
    Возвращает список ходов [{pivot, turn}, …].
    """
    if rng is None:
        rng = random.Random()
    pivots = enumerate_pivots(board_size)
    if not pivots:
        return []
    moves: list[dict] = []
    prev_pv: Optional[Tuple[int, int]] = None
    for _ in range(move_count):
        # Избегаем повтора того же pivot подряд (для лучшего перемешивания)
        candidates = [pv for pv in pivots if pv != prev_pv] or pivots
        pv = rng.choice(candidates)
        turn = rng.choice([1, -1])
        rotate(color_map, pv[0], pv[1], turn)
        moves.append({'pivot': f"p_{pv[0]}_{pv[1]}", 'turn': turn})
        prev_pv = pv
    return moves


def check_solved(current: Dict[str, int], target: Dict[str, int]) -> bool:
    """Совпадает ли текущее состояние с целевым."""
    return current == target


def count_correct(current: Dict[str, int], target: Dict[str, int]) -> int:
    """Число треугольников, стоящих на своём целевом цвете."""
    return sum(1 for k in target if current.get(k) == target[k])
