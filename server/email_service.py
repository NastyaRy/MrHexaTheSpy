"""
Отправка email-верификации через SMTP (aiosmtplib).
Конфигурация загружается из переменных окружения / .env файла.
"""

from __future__ import annotations

import os
from email.message import EmailMessage
from pathlib import Path

import aiosmtplib

_ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def _load_env() -> None:
    """Загрузить переменные из .env (простой парсинг KEY=VALUE)."""
    if not _ENV_FILE.exists():
        return
    for line in _ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if "=" in line:
            key, _, val = line.partition("=")
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val


_load_env()

SMTP_HOST = os.environ.get("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "")
SMTP_PASS = os.environ.get("SMTP_PASS", "")
SMTP_FROM = os.environ.get("SMTP_FROM", "noreply@hexaspy.example.com")
BASE_URL = os.environ.get("BASE_URL", "http://localhost:8000")


async def send_verification_email(to_email: str, token: str) -> None:
    """Отправить письмо с кнопкой подтверждения email."""
    verify_url = f"{BASE_URL}/api/verify?token={token}"

    html = f"""\
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family:sans-serif; background:#0a0f1a; color:#e2e8f0; padding:32px;">
  <div style="max-width:480px; margin:auto; background:#111827; border-radius:12px; padding:32px; text-align:center;">
    <h1 style="color:#22d3ee; font-size:24px;">Mr. Hexa The Spy</h1>
    <p style="margin:24px 0;">Подтвердите ваш email, чтобы начать работу, Агент.</p>
    <a href="{verify_url}"
       style="display:inline-block; padding:12px 32px; background:#22d3ee; color:#000;
              font-weight:bold; text-decoration:none; border-radius:8px; font-size:16px;">
      Подтвердить email
    </a>
    <p style="margin-top:24px; font-size:12px; color:#94a3b8;">
      Или перейдите по ссылке: <a href="{verify_url}" style="color:#22d3ee;">{verify_url}</a>
    </p>
  </div>
</body>
</html>"""

    msg = EmailMessage()
    msg["From"] = SMTP_FROM
    msg["To"] = to_email
    msg["Subject"] = "MrHexaTheSpy — Подтверждение email"
    msg.set_content(f"Подтвердите email: {verify_url}")
    msg.add_alternative(html, subtype="html")

    await aiosmtplib.send(
        msg,
        hostname=SMTP_HOST,
        port=SMTP_PORT,
        username=SMTP_USER or None,
        password=SMTP_PASS or None,
        start_tls=True,
    )
