"""
Инициализация БД: схема, тестовые пользователи, уровни.

Запуск: python -m server.seed_data
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import random
import sqlite3
from pathlib import Path
from typing import Dict, List

from server.hex_geometry import (
    enumerate_triangles,
    enumerate_pivots,
    tri_id,
    pivot_id,
    triangle_center_px,
)
from server.game_logic import make_color_map, rotate

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "hexaspy.db"

# ── палитра из дизайн-дока ───────────────────────────────────────

PALETTE_FULL = [
    "#0f172a",  # 0 — полночь
    "#ef4444",  # 1 — алый
    "#f97316",  # 2 — янтарь
    "#eab308",  # 3 — золото
    "#22c55e",  # 4 — нефрит
    "#14b8a6",  # 5 — бирюза
    "#3b82f6",  # 6 — кобальт
    "#a855f7",  # 7 — аметист
]


def _hash_password(password: str) -> str:
    salt = "hexaspy_proto_salt"
    return hashlib.sha256(f"{salt}:{password}".encode()).hexdigest()


# ── генерация паттернов ──────────────────────────────────────────

def _pattern_alternating(board_size: int, n_colors: int = 2) -> Dict[str, int]:
    """Чередование цветов по углу от центра."""
    tris = enumerate_triangles(board_size)
    cmap: dict[str, int] = {}
    for p, q, o in tris:
        cx, cy = triangle_center_px(p, q, o)
        angle = math.atan2(cy, cx)
        sector = int((angle + math.pi) / (2 * math.pi) * n_colors * 2) % n_colors
        cmap[tri_id(p, q, o)] = sector
    return cmap


def _pattern_rings(board_size: int, n_colors: int = 2) -> Dict[str, int]:
    """Кольца: цвет зависит от расстояния до центра."""
    tris = enumerate_triangles(board_size)
    cmap: dict[str, int] = {}
    max_dist = 0.0
    centers = []
    for p, q, o in tris:
        cx, cy = triangle_center_px(p, q, o)
        d = math.sqrt(cx * cx + cy * cy)
        centers.append((tri_id(p, q, o), d))
        max_dist = max(max_dist, d)
    for tid, d in centers:
        band = int(d / (max_dist + 0.01) * n_colors)
        cmap[tid] = min(band, n_colors - 1)
    return cmap


def _pattern_sectors(board_size: int, n_colors: int = 3) -> Dict[str, int]:
    """Секторы: поле делится на n_colors равных секторов."""
    tris = enumerate_triangles(board_size)
    cmap: dict[str, int] = {}
    for p, q, o in tris:
        cx, cy = triangle_center_px(p, q, o)
        angle = math.atan2(cy, cx) + math.pi
        sector = int(angle / (2 * math.pi) * n_colors) % n_colors
        cmap[tri_id(p, q, o)] = sector
    return cmap


def _pattern_flower(board_size: int) -> Dict[str, int]:
    """Цветок: центральное кольцо одного цвета, лепестки другого."""
    tris = enumerate_triangles(board_size)
    cmap: dict[str, int] = {}
    for p, q, o in tris:
        cx, cy = triangle_center_px(p, q, o)
        d = math.sqrt(cx * cx + cy * cy)
        angle = math.atan2(cy, cx)
        petal = int((angle + math.pi) / (math.pi / 3)) % 2
        if d < 0.6:
            cmap[tri_id(p, q, o)] = 2
        elif petal == 0:
            cmap[tri_id(p, q, o)] = 1
        else:
            cmap[tri_id(p, q, o)] = 0
    return cmap


def _validate_pattern(cmap: dict, min_colors: int) -> bool:
    """Проверить что паттерн использует >= min_colors разных цветов."""
    used = len(set(cmap.values()))
    return used >= min_colors


def _generate_shuffle(board_size: int, n_moves: int,
                      seed: int = 42) -> List[Dict]:
    """Генерация корректных shuffle-ходов.
    Гарантирует отсутствие обратных последовательных ходов."""
    rng = random.Random(seed)
    pivots = enumerate_pivots(board_size)
    if not pivots:
        return []
    moves: list[dict] = []
    prev_pv = None
    prev_turn = 0
    for _ in range(n_moves):
        if len(pivots) > 1:
            candidates = [pv for pv in pivots if pv != prev_pv]
        else:
            candidates = pivots
        pv = rng.choice(candidates)
        if pv == prev_pv:
            turn = prev_turn  # тот же pivot — тот же direction, не отменяем
        else:
            turn = rng.choice([1, -1])
        moves.append({"pivot": pivot_id(*pv), "turn": turn})
        prev_pv = pv
        prev_turn = turn
    return moves


# ── кодовые слова для названий уровней ────────────────────────────

_CODE_WORDS = [
    "Primer", "Signal", "Compass", "Prism", "Honeycomb",
    "Shadow", "Cipher", "Falcon", "Vortex", "Eclipse",
    "Phantom", "Mirage", "Cobra", "Nexus", "Raven",
    "Sparrow", "Thunder", "Glacier", "Zenith", "Omega",
    "Horizon", "Tempest", "Scepter", "Phoenix", "Matrix",
    "Aurora", "Dagger", "Sentinel", "Hydra", "Obelisk",
    "Chimera", "Cascade", "Enigma", "Titan", "Specter",
    "Inferno", "Bastion", "Cyclone", "Nebula", "Raptor",
    "Obsidian", "Viper", "Apex", "Trident", "Eclipse II",
    "Havoc", "Wraith", "Dominion", "Cerberus", "Abyss",
]

# ── тиры сложности ────────────────────────────────────────────────
# (boardSize, n_colors, shuffle_min, shuffle_max)

_TIERS = [
    (2, 2, 2, 4),     # уровни 1-5: N=2, 2 цвета
    (3, 2, 3, 6),     # уровни 6-12: N=3, 2 цвета
    (3, 3, 5, 8),     # уровни 13-20: N=3, 3 цвета
    (4, 2, 6, 10),    # уровни 21-25: N=4, 2-3 цвета
    (4, 3, 8, 12),    # уровни 26-30: N=4, 3 цвета
    (4, 4, 10, 14),   # уровни 31-35: N=4, 4 цвета
    (5, 3, 10, 14),   # уровни 36-40: N=5, 3 цвета
    (5, 4, 12, 16),   # уровни 41-45: N=5, 4 цвета
    (6, 4, 14, 18),   # уровни 46-48: N=6, 4 цвета
    (6, 5, 16, 20),   # уровни 49-50: N=6, 5 цветов
]

_TIER_RANGES = [
    (1, 5), (6, 12), (13, 20), (21, 25), (26, 30),
    (31, 35), (36, 40), (41, 45), (46, 48), (49, 50),
]

_PATTERNS = ["alternating", "sectors", "rings", "flower"]

# Подмножества палитры для разного числа цветов
_PALETTE_SETS = {
    2: [[0, 1], [0, 6], [1, 4], [0, 4], [6, 1], [0, 7], [4, 2]],
    3: [[0, 1, 6], [0, 2, 4], [1, 4, 7], [0, 6, 3], [0, 1, 5]],
    4: [[0, 1, 4, 6], [0, 2, 5, 7], [1, 3, 4, 6], [0, 1, 6, 7]],
    5: [[0, 1, 2, 4, 6], [0, 1, 3, 5, 7], [0, 2, 4, 6, 7]],
}


def _generate_levels() -> List[Dict]:
    """Программная генерация 50 уровней с прогрессивной сложностью."""
    levels: list[dict] = []
    for tier_idx, ((start, end), (bs, nc, sh_min, sh_max)) in enumerate(
        zip(_TIER_RANGES, _TIERS)
    ):
        count = end - start + 1
        palette_options = _PALETTE_SETS[nc]
        for j in range(count):
            i = start + j  # 1-based level number
            t = j / max(count - 1, 1)
            shuffle_count = sh_min + round(t * (sh_max - sh_min))
            pattern = _PATTERNS[(i - 1) % len(_PATTERNS)]
            pal_idx = palette_options[(i - 1) % len(palette_options)]
            levels.append({
                "slug": f"op_{i:03d}",
                "name": f"Operation {_CODE_WORDS[i - 1]}",
                "boardSize": bs,
                "paletteIdx": pal_idx,
                "pattern": pattern,
                "minColors": nc,
                "shuffleCount": shuffle_count,
                "shuffleSeed": 1000 + i * 7,
            })
    return levels


LEVELS = _generate_levels()


def _build_level(defn: dict, level_number: int) -> dict:
    bs = defn["boardSize"]
    n_colors = len(defn["paletteIdx"])
    min_colors = defn.get("minColors", 2)
    palette = [PALETTE_FULL[i] for i in defn["paletteIdx"]]

    pat = defn["pattern"]
    target = _gen_pattern(pat, bs, n_colors)

    if not _validate_pattern(target, min_colors):
        target = _pattern_sectors(bs, n_colors)
        if not _validate_pattern(target, min_colors):
            target = _pattern_alternating(bs, n_colors)

    assert _validate_pattern(target, 2), (
        f"Уровень {level_number} ({defn['slug']}): "
        f"паттерн использует {len(set(target.values()))} цвет(ов), "
        f"минимум 2."
    )

    shuffle_moves = _generate_shuffle(
        bs, defn["shuffleCount"], defn["shuffleSeed"]
    )

    return {
        "id": level_number,
        "slug": defn["slug"],
        "name": defn["name"],
        "boardSize": bs,
        "palette": palette,
        "targetTriangles": target,
        "shuffleMoves": shuffle_moves,
        "optimalMoves": defn["shuffleCount"],
    }


def _gen_pattern(pat: str, bs: int, n_colors: int) -> Dict[str, int]:
    if pat == "alternating":
        return _pattern_alternating(bs, n_colors)
    elif pat == "rings":
        return _pattern_rings(bs, n_colors)
    elif pat == "sectors":
        return _pattern_sectors(bs, n_colors)
    elif pat == "flower":
        return _pattern_flower(bs)
    return make_color_map(bs, 0)


# ── инициализация БД ─────────────────────────────────────────────

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    username    TEXT    UNIQUE NOT NULL,
    pw_hash     TEXT    NOT NULL,
    display_name TEXT   NOT NULL,
    lang        TEXT    NOT NULL DEFAULT 'ru',
    email       TEXT    UNIQUE,
    verified    INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS levels (
    id              INTEGER PRIMARY KEY,
    slug            TEXT    UNIQUE NOT NULL,
    name            TEXT    NOT NULL,
    board_size      INTEGER NOT NULL,
    palette_json    TEXT    NOT NULL,
    target_json     TEXT    NOT NULL,
    shuffle_json    TEXT    NOT NULL,
    optimal_moves   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS progress (
    user_id     INTEGER NOT NULL,
    level_id    INTEGER NOT NULL,
    completed   INTEGER NOT NULL DEFAULT 0,
    best_moves  INTEGER,
    best_time_s REAL,
    PRIMARY KEY (user_id, level_id),
    FOREIGN KEY (user_id)  REFERENCES users(id),
    FOREIGN KEY (level_id) REFERENCES levels(id)
);

CREATE TABLE IF NOT EXISTS runs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    level_id    INTEGER NOT NULL,
    moves       INTEGER NOT NULL,
    time_s      REAL    NOT NULL,
    moves_json  TEXT    NOT NULL,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id)  REFERENCES users(id),
    FOREIGN KEY (level_id) REFERENCES levels(id)
);

CREATE TABLE IF NOT EXISTS email_tokens (
    token       TEXT    PRIMARY KEY,
    user_id     INTEGER NOT NULL,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
);
"""

TEST_USERS = [
    ("agent007", "hexaspy",  "Agent James"),
    ("cipher42", "puzzle99", "Cipher Master"),
    ("shadow13", "stealth",  "Shadow Walker"),
]


def seed() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    if DB_PATH.exists():
        DB_PATH.unlink()

    conn = sqlite3.connect(str(DB_PATH))
    conn.executescript(SCHEMA)

    for uname, pwd, dname in TEST_USERS:
        conn.execute(
            "INSERT INTO users (username, pw_hash, display_name) VALUES (?,?,?)",
            (uname, _hash_password(pwd), dname),
        )

    for i, defn in enumerate(LEVELS, start=1):
        lvl = _build_level(defn, i)
        conn.execute(
            "INSERT INTO levels (id,slug,name,board_size,palette_json,"
            "target_json,shuffle_json,optimal_moves) VALUES (?,?,?,?,?,?,?,?)",
            (
                lvl["id"],
                lvl["slug"],
                lvl["name"],
                lvl["boardSize"],
                json.dumps(lvl["palette"]),
                json.dumps(lvl["targetTriangles"]),
                json.dumps(lvl["shuffleMoves"]),
                lvl["optimalMoves"],
            ),
        )

    conn.commit()
    conn.close()
    print(f"[seed] БД создана: {DB_PATH}")
    print(f"[seed] Пользователей: {len(TEST_USERS)}")
    print(f"[seed] Уровней: {len(LEVELS)}")


if __name__ == "__main__":
    seed()
