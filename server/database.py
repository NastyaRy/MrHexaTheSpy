"""
Асинхронный доступ к SQLite через aiosqlite.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional

import aiosqlite

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "hexaspy.db"


async def _fetch_one(query: str, params: tuple = ()) -> Optional[Dict[str, Any]]:
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(query, params) as cur:
            row = await cur.fetchone()
            return dict(row) if row else None


async def _fetch_all(query: str, params: tuple = ()) -> List[Dict[str, Any]]:
    async with aiosqlite.connect(str(DB_PATH)) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(query, params) as cur:
            return [dict(r) for r in await cur.fetchall()]


async def _execute(query: str, params: tuple = ()) -> None:
    async with aiosqlite.connect(str(DB_PATH)) as db:
        await db.execute(query, params)
        await db.commit()


# ── пользователи ─────────────────────────────────────────────────

async def get_user_by_name(username: str) -> Optional[Dict[str, Any]]:
    return await _fetch_one(
        "SELECT id, username, pw_hash, display_name, lang, email, verified "
        "FROM users WHERE username=?",
        (username,),
    )


async def get_user_by_id(user_id: int) -> Optional[Dict[str, Any]]:
    return await _fetch_one(
        "SELECT id, username, display_name, lang, email, verified FROM users WHERE id=?",
        (user_id,),
    )


async def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    return await _fetch_one(
        "SELECT id, username, pw_hash, display_name, lang, email, verified "
        "FROM users WHERE email=?",
        (email,),
    )


async def create_user(username: str, email: str, pw_hash: str,
                       display_name: str) -> int:
    async with aiosqlite.connect(str(DB_PATH)) as conn:
        cur = await conn.execute(
            "INSERT INTO users (username, email, pw_hash, display_name, verified) "
            "VALUES (?,?,?,?,0)",
            (username, email, pw_hash, display_name),
        )
        await conn.commit()
        return cur.lastrowid


async def verify_user(user_id: int) -> None:
    await _execute("UPDATE users SET verified=1 WHERE id=?", (user_id,))


async def update_user_lang(user_id: int, lang: str) -> None:
    await _execute(
        "UPDATE users SET lang=? WHERE id=?",
        (lang, user_id),
    )


# ── email-токены ─────────────────────────────────────────────────

async def save_email_token(token: str, user_id: int) -> None:
    await _execute(
        "INSERT INTO email_tokens (token, user_id) VALUES (?,?)",
        (token, user_id),
    )


async def get_email_token(token: str) -> Optional[Dict[str, Any]]:
    return await _fetch_one(
        "SELECT token, user_id, created_at FROM email_tokens WHERE token=?",
        (token,),
    )


async def delete_email_token(token: str) -> None:
    await _execute("DELETE FROM email_tokens WHERE token=?", (token,))


# ── уровни ───────────────────────────────────────────────────────

async def get_levels_list() -> List[Dict[str, Any]]:
    rows = await _fetch_all(
        "SELECT id, slug, name, board_size, optimal_moves, palette_json "
        "FROM levels ORDER BY id"
    )
    return rows


async def get_level(level_id: int) -> Optional[Dict[str, Any]]:
    row = await _fetch_one("SELECT * FROM levels WHERE id=?", (level_id,))
    if not row:
        return None
    return {
        "id": row["id"],
        "slug": row["slug"],
        "name": row["name"],
        "boardSize": row["board_size"],
        "palette": json.loads(row["palette_json"]),
        "targetTriangles": json.loads(row["target_json"]),
        "shuffleMoves": json.loads(row["shuffle_json"]),
        "optimalMoves": row["optimal_moves"],
    }


# ── прогресс ─────────────────────────────────────────────────────

async def get_progress(user_id: int) -> List[Dict[str, Any]]:
    return await _fetch_all(
        "SELECT level_id, completed, best_moves, best_time_s "
        "FROM progress WHERE user_id=?",
        (user_id,),
    )


async def save_progress(user_id: int, level_id: int,
                         moves: int, time_s: float) -> None:
    existing = await _fetch_one(
        "SELECT best_moves FROM progress WHERE user_id=? AND level_id=?",
        (user_id, level_id),
    )
    if existing is None:
        await _execute(
            "INSERT INTO progress (user_id,level_id,completed,best_moves,best_time_s) "
            "VALUES (?,?,1,?,?)",
            (user_id, level_id, moves, time_s),
        )
    else:
        best = existing["best_moves"]
        if best is None or moves < best:
            await _execute(
                "UPDATE progress SET completed=1, best_moves=?, best_time_s=? "
                "WHERE user_id=? AND level_id=?",
                (moves, time_s, user_id, level_id),
            )


# ── записи прохождений (runs) ────────────────────────────────────

async def save_run(user_id: int, level_id: int,
                   moves: int, time_s: float,
                   moves_json: list) -> int:
    async with aiosqlite.connect(str(DB_PATH)) as db:
        cur = await db.execute(
            "INSERT INTO runs (user_id,level_id,moves,time_s,moves_json) "
            "VALUES (?,?,?,?,?)",
            (user_id, level_id, moves, time_s, json.dumps(moves_json)),
        )
        await db.commit()
        return cur.lastrowid


async def get_runs(level_id: int,
                   user_id: Optional[int] = None) -> List[Dict[str, Any]]:
    if user_id is not None:
        rows = await _fetch_all(
            "SELECT r.id as run_id, r.user_id, u.username, u.display_name,"
            " r.moves, r.time_s, r.created_at, r.moves_json"
            " FROM runs r JOIN users u ON r.user_id=u.id"
            " WHERE r.level_id=? AND r.user_id=?"
            " ORDER BY r.moves ASC, r.time_s ASC",
            (level_id, user_id),
        )
    else:
        rows = await _fetch_all(
            "SELECT r.id as run_id, r.user_id, u.username, u.display_name,"
            " r.moves, r.time_s, r.created_at, r.moves_json"
            " FROM runs r JOIN users u ON r.user_id=u.id"
            " WHERE r.level_id=?"
            " ORDER BY r.moves ASC, r.time_s ASC",
            (level_id,),
        )
    for row in rows:
        mj = row.pop("moves_json", "[]")
        try:
            parsed = json.loads(mj) if isinstance(mj, str) else mj
            row["rotations"] = len(parsed) if isinstance(parsed, list) else 0
        except (json.JSONDecodeError, TypeError):
            row["rotations"] = 0
    return rows


async def get_run_by_id(run_id: int) -> Optional[Dict[str, Any]]:
    row = await _fetch_one(
        "SELECT r.*, u.username, u.display_name"
        " FROM runs r JOIN users u ON r.user_id=u.id"
        " WHERE r.id=?",
        (run_id,),
    )
    if not row:
        return None
    return {
        "id": row["id"],
        "userId": row["user_id"],
        "username": row["username"],
        "displayName": row["display_name"],
        "levelId": row["level_id"],
        "moves": row["moves"],
        "timeS": row["time_s"],
        "movesJson": json.loads(row["moves_json"]),
        "createdAt": row["created_at"],
    }
