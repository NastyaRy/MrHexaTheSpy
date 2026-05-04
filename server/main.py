"""
FastAPI-приложение MrHexaTheSpy.
"""

from __future__ import annotations

import copy
import hashlib
import json
import logging
import re
import uuid
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from server import database as db
from server.email_service import send_verification_email
from server.hex_geometry import (
    build_board_data,
    enumerate_pivots,
    enumerate_triangles,
    parse_pivot_id,
    tri_id,
)
from server.game_logic import make_color_map, rotate


def _classify_difficulty(board_size: int, shuffle_count: int) -> str:
    """Категория сложности по размеру поля и числу shuffle-ходов."""
    if board_size <= 2:
        return "training"
    if board_size == 3 and shuffle_count <= 6:
        return "beginner"
    if board_size == 3 or (board_size == 4 and shuffle_count <= 10):
        return "intermediate"
    if board_size <= 5:
        return "advanced"
    return "expert"

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

app = FastAPI(title="MrHexaTheSpy")

# ── простое хранилище сессий (in-memory, для прототипа) ──────────

sessions: Dict[str, dict] = {}  # token → {user_id, username, display_name}


def _hash_password(password: str) -> str:
    salt = "hexaspy_proto_salt"
    return hashlib.sha256(f"{salt}:{password}".encode()).hexdigest()


# ── модели запросов ──────────────────────────────────────────────

class LoginRequest(BaseModel):
    username: str
    password: str


class StartRequest(BaseModel):
    level_id: int


class RotateRequest(BaseModel):
    level_id: int
    pivot: str
    direction: int  # +1 CW, -1 CCW


class CompleteRequest(BaseModel):
    level_id: int
    moves: int
    time_s: float
    moves_json: List = []


class ProfileRequest(BaseModel):
    lang: str


class RegisterRequest(BaseModel):
    username: str
    email: str
    password: str
    display_name: str


# ── авторизация ──────────────────────────────────────────────────

def _get_user(request: Request) -> Optional[dict]:
    token = request.cookies.get("session")
    if token and token in sessions:
        return sessions[token]
    return None


def _require_user(request: Request) -> dict:
    user = _get_user(request)
    if not user:
        raise HTTPException(401, "Не авторизован")
    return user


@app.post("/api/login")
async def login(body: LoginRequest, response: Response):
    user = await db.get_user_by_name(body.username)
    if not user or user["pw_hash"] != _hash_password(body.password):
        raise HTTPException(401, "Неверный логин или пароль")
    if not user.get("verified", 1):
        raise HTTPException(403, "EMAIL_NOT_VERIFIED")
    token = uuid.uuid4().hex
    sessions[token] = {
        "user_id": user["id"],
        "username": user["username"],
        "display_name": user["display_name"],
        "lang": user.get("lang", "ru"),
    }
    response = JSONResponse({
        "ok": True,
        "user": {
            "username": user["username"],
            "displayName": user["display_name"],
            "lang": user.get("lang", "ru"),
        },
    })
    response.set_cookie("session", token, httponly=True, samesite="lax")
    return response


@app.post("/api/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session")
    if token:
        sessions.pop(token, None)
    resp = JSONResponse({"ok": True})
    resp.delete_cookie("session")
    return resp


@app.get("/api/me")
async def me(request: Request):
    user = _get_user(request)
    if not user:
        return JSONResponse({"ok": False}, status_code=401)
    return {"ok": True, "user": {
        "user_id": user["user_id"],
        "username": user["username"],
        "display_name": user["display_name"],
        "lang": user.get("lang", "ru"),
    }}


# ── уровни ───────────────────────────────────────────────────────

@app.get("/api/levels")
async def list_levels(request: Request):
    user = _require_user(request)
    levels = await db.get_levels_list()
    progress = await db.get_progress(user["user_id"])
    prog_map = {p["level_id"]: p for p in progress}
    result = []
    for lv in levels:
        p = prog_map.get(lv["id"])
        bs = lv["board_size"]
        palette = json.loads(lv["palette_json"]) if isinstance(lv["palette_json"], str) else lv["palette_json"]
        color_count = len(palette)
        pivot_count = len(enumerate_pivots(bs))
        difficulty = _classify_difficulty(bs, lv["optimal_moves"])
        result.append({
            "id": lv["id"],
            "slug": lv["slug"],
            "name": lv["name"],
            "boardSize": bs,
            "optimalMoves": lv["optimal_moves"],
            "completed": bool(p and p["completed"]) if p else False,
            "bestMoves": p["best_moves"] if p else None,
            "difficulty": difficulty,
            "colorCount": color_count,
            "pivotCount": pivot_count,
        })
    return {"ok": True, "levels": result}


@app.get("/api/levels/{level_id}")
async def get_level(level_id: int, request: Request):
    _require_user(request)
    lvl = await db.get_level(level_id)
    if not lvl:
        raise HTTPException(404, "Уровень не найден")
    return {"ok": True, "level": lvl}


# ── игровой процесс ─────────────────────────────────────────────

@app.post("/api/game/start")
async def game_start(body: StartRequest, request: Request):
    """Начать уровень: вернуть перемешанное состояние и геометрию."""
    _require_user(request)
    lvl = await db.get_level(body.level_id)
    if not lvl:
        raise HTTPException(404, "Уровень не найден")

    board = build_board_data(lvl["boardSize"])
    target = lvl["targetTriangles"]

    # Строим начальное (перемешанное) состояние
    shuffled = dict(target)
    for move in lvl["shuffleMoves"]:
        pp, pq = parse_pivot_id(move["pivot"])
        rotate(shuffled, pp, pq, move["turn"])

    return {
        "ok": True,
        "boardSize": lvl["boardSize"],
        "palette": lvl["palette"],
        "target": target,
        "current": shuffled,
        "optimalMoves": lvl["optimalMoves"],
        "geometry": {
            "triangles": board["triangles"],
            "pivots": board["pivots"],
            "pivotRings": board["pivotRings"],
        },
    }


@app.post("/api/game/complete")
async def game_complete(body: CompleteRequest, request: Request):
    user = _require_user(request)
    run_id = await db.save_run(user["user_id"], body.level_id,
                               body.moves, body.time_s, body.moves_json)
    await db.save_progress(user["user_id"], body.level_id,
                           body.moves, body.time_s)
    return {"ok": True, "runId": run_id}


# ── рекорды / replay ─────────────────────────────────────────────

@app.get("/api/records/{level_id}")
async def get_records(level_id: int, request: Request, my: int = 0):
    user = _require_user(request)
    uid = user["user_id"] if my else None
    rows = await db.get_runs(level_id, uid)
    records = []
    for r in rows:
        records.append({
            "runId": r["run_id"],
            "username": r["username"],
            "displayName": r["display_name"],
            "moves": r["moves"],
            "rotations": r.get("rotations", 0),
            "timeS": r["time_s"],
            "createdAt": r["created_at"],
            "isMine": r["user_id"] == user["user_id"],
        })
    return {"ok": True, "records": records}


@app.get("/api/runs/{run_id}")
async def get_run(run_id: int, request: Request):
    _require_user(request)
    run = await db.get_run_by_id(run_id)
    if not run:
        raise HTTPException(404, "Запись не найдена")
    return {"ok": True, "run": run}


# ── профиль ──────────────────────────────────────────────────────

VALID_LANGS = {"ru", "en", "es", "fr"}


@app.get("/api/profile")
async def get_profile(request: Request):
    user = _require_user(request)
    profile = await db.get_user_by_id(user["user_id"])
    if not profile:
        raise HTTPException(404, "Пользователь не найден")
    return {
        "ok": True,
        "profile": {
            "username": profile["username"],
            "displayName": profile["display_name"],
            "lang": profile.get("lang", "ru"),
        },
    }


@app.put("/api/profile")
async def update_profile(body: ProfileRequest, request: Request):
    user = _require_user(request)
    if body.lang not in VALID_LANGS:
        raise HTTPException(400, f"Неподдерживаемый язык: {body.lang}")
    await db.update_user_lang(user["user_id"], body.lang)
    user["lang"] = body.lang
    return {"ok": True}


# ── регистрация и верификация ──────────────────────────────────────

EMAIL_RE = re.compile(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$")

logger = logging.getLogger("hexaspy")


@app.post("/api/register")
async def register(body: RegisterRequest):
    if not body.username or len(body.username) < 3:
        raise HTTPException(400, "USERNAME_TOO_SHORT")
    if not EMAIL_RE.match(body.email):
        raise HTTPException(400, "INVALID_EMAIL")
    if len(body.password) < 6:
        raise HTTPException(400, "PASSWORD_TOO_SHORT")

    existing_user = await db.get_user_by_name(body.username)
    if existing_user:
        raise HTTPException(409, "USERNAME_TAKEN")

    existing_email = await db.get_user_by_email(body.email)
    if existing_email:
        raise HTTPException(409, "EMAIL_TAKEN")

    pw_hash = _hash_password(body.password)
    display = body.display_name.strip() or body.username
    user_id = await db.create_user(body.username, body.email, pw_hash, display)

    token = uuid.uuid4().hex
    await db.save_email_token(token, user_id)

    try:
        await send_verification_email(body.email, token)
    except Exception as exc:
        logger.warning("SMTP send failed: %s", exc)

    return {"ok": True}


@app.get("/api/verify")
async def verify_email(token: str):
    row = await db.get_email_token(token)
    if not row:
        return HTMLResponse(
            "<html><body style='font-family:sans-serif;background:#0a0f1a;color:#e2e8f0;"
            "display:flex;align-items:center;justify-content:center;height:100vh'>"
            "<div style='text-align:center'><h1 style='color:#ef4444'>Ссылка недействительна</h1>"
            "<p>Токен не найден или уже использован.</p></div></body></html>",
            status_code=400,
        )
    await db.verify_user(row["user_id"])
    await db.delete_email_token(token)
    return HTMLResponse(
        "<html><body style='font-family:sans-serif;background:#0a0f1a;color:#e2e8f0;"
        "display:flex;align-items:center;justify-content:center;height:100vh'>"
        "<div style='text-align:center'>"
        "<h1 style='color:#22d3ee'>Email подтверждён!</h1>"
        "<p>Теперь вы можете <a href='/' style='color:#22d3ee'>войти</a>.</p>"
        "</div></body></html>"
    )


# ── статика ──────────────────────────────────────────────────────

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/{path:path}")
async def serve_spa(path: str):
    """Любой путь → index.html (SPA)."""
    index = STATIC_DIR / "index.html"
    if not index.exists():
        raise HTTPException(404)
    return FileResponse(str(index))
