# MrHexaTheSpy — Техническая архитектура

## 1. Обзор

**MrHexaTheSpy** — браузерная головоломка на гексагональной сетке в шпионской стилистике. Игрок вращает группы из 6 треугольников вокруг узловых точек (pivots), чтобы привести поле к целевому паттерну.

Архитектура — классическое **SPA** (Single Page Application):
- **Frontend**: Vanilla JavaScript + HTML5 Canvas + CSS
- **Backend**: Python (FastAPI) + SQLite
- **Протокол**: REST API через JSON, сессии через httpOnly cookie

```
┌─────────────────────────────────────────────┐
│                  Браузер                     │
│  ┌──────────┐ ┌─────────┐ ┌──────────────┐  │
│  │ app.js   │ │ game.js │ │ renderer.js  │  │
│  │ (роутинг,│ │ (состо- │ │ (Canvas      │  │
│  │  i18n)   │ │  яние)  │ │  рендеринг)  │  │
│  └────┬─────┘ └────┬────┘ └──────────────┘  │
│       │            │                         │
│  ┌────┴────┐ ┌─────┴──────┐ ┌────────────┐  │
│  │ api.js  │ │hex_geo.js  │ │  i18n.js   │  │
│  │ (fetch) │ │(геометрия) │ │ (переводы) │  │
│  └────┬────┘ └────────────┘ └────────────┘  │
│       │ REST (JSON)                          │
└───────┼──────────────────────────────────────┘
        │
┌───────┼──────────────────────────────────────┐
│       ▼       Сервер (uvicorn)               │
│  ┌─────────────────────────────────────────┐ │
│  │          main.py (FastAPI)              │ │
│  │   routes: /api/login, /api/levels, …    │ │
│  └────┬──────────┬──────────┬──────────────┘ │
│       │          │          │                 │
│  ┌────┴───┐ ┌────┴────┐ ┌──┴──────────────┐ │
│  │database│ │hex_geo  │ │  game_logic.py  │ │
│  │  .py   │ │  .py    │ │ (rotate,check)  │ │
│  └────┬───┘ └─────────┘ └─────────────────┘ │
│       │                                      │
│  ┌────┴───┐                                  │
│  │ SQLite │  data/hexaspy.db                 │
│  └────────┘                                  │
└──────────────────────────────────────────────┘
```

---

## 2. Структура проекта

```
MrHexaTheSpy/
├── docs/
│   ├── project-overview.md      # Дизайн-документ (геймдизайн)
│   └── architecture.md          # Этот файл
├── server/
│   ├── __init__.py              # Пакет Python
│   ├── main.py                  # FastAPI-приложение, все HTTP-эндпоинты
│   ├── database.py              # Асинхронный доступ к SQLite (aiosqlite)
│   ├── email_service.py         # Отправка email-верификации (aiosmtplib)
│   ├── hex_geometry.py          # Геометрия гексагональной сетки (серверная)
│   ├── game_logic.py            # Вращение, перемешивание, проверка решения
│   └── seed_data.py             # Инициализация БД: схема, пользователи, уровни
├── static/
│   ├── index.html               # Единственный HTML-файл SPA
│   ├── css/
│   │   └── style.css            # Все стили (тема «Dark Intel»)
│   └── js/
│       ├── hex_geometry.js      # Геометрия (зеркало серверного hex_geometry.py)
│       ├── i18n.js              # Система переводов (ru, en, es, fr)
│       ├── api.js               # HTTP-клиент (fetch-обёртки)
│       ├── renderer.js          # Canvas-рендеринг поля и анимаций
│       ├── game.js              # Клиентское игровое состояние
│       └── app.js               # Роутинг экранов, обработка ввода, UI
├── data/
│   └── hexaspy.db               # SQLite БД (создаётся seed_data.py, в .gitignore)
├── requirements.txt             # Python-зависимости
├── .env.example                 # Шаблон настроек SMTP
├── start.bat                    # Запуск на Windows
├── run.sh                       # Деплой на Ubuntu
└── .gitignore
```

---

## 3. Технологический стек

| Слой | Технология | Версия / Детали |
|------|-----------|-----------------|
| Язык бэкенда | Python 3.10+ | Стандартная библиотека + FastAPI |
| Web-фреймворк | FastAPI | Async ASGI-фреймворк |
| ASGI-сервер | uvicorn\[standard\] | С поддержкой watchfiles |
| База данных | SQLite 3 | Файл `data/hexaspy.db` |
| ORM / Драйвер БД | aiosqlite | Асинхронная обёртка sqlite3 |
| Валидация запросов | Pydantic v2 | Через FastAPI BaseModel |
| Фронтенд | Vanilla JS (ES2020) | Без фреймворков, IIFE-модули |
| Рендеринг | HTML5 Canvas 2D | Треугольники, анимации вращения |
| Стилизация | CSS3 (custom properties) | Тема «Dark Intel» |
| Интернационализация | Собственная i18n.js | 4 языка: ru, en, es, fr |

### Python-зависимости (`requirements.txt`)

```
fastapi
uvicorn[standard]
aiosqlite
python-multipart
aiosmtplib
```

---

## 4. База данных

### 4.1 Расположение и жизненный цикл

- Файл: `data/hexaspy.db` (SQLite)
- Создаётся скриптом `python -m server.seed_data`
- При каждом запуске seed старая БД **удаляется** и создаётся заново
- В `.gitignore` — файл БД не коммитится

### 4.2 Схема таблиц

#### `users` — Пользователи

| Колонка | Тип | Описание |
|---------|-----|----------|
| id | INTEGER PK AUTOINCREMENT | Уникальный ID |
| username | TEXT UNIQUE NOT NULL | Логин для входа |
| pw_hash | TEXT NOT NULL | SHA-256 хеш пароля с солью |
| display_name | TEXT NOT NULL | Отображаемое имя (позывной) |
| lang | TEXT NOT NULL DEFAULT 'ru' | Предпочитаемый язык интерфейса |
| email | TEXT UNIQUE | Email для верификации |
| verified | INTEGER NOT NULL DEFAULT 1 | 1 = email подтверждён (тестовые: 1, новые: 0 до верификации) |

#### `levels` — Уровни

| Колонка | Тип | Описание |
|---------|-----|----------|
| id | INTEGER PK | Порядковый номер уровня |
| slug | TEXT UNIQUE NOT NULL | URL-совместимый идентификатор |
| name | TEXT NOT NULL | Название операции |
| board_size | INTEGER NOT NULL | Размер поля N (2, 3, 4…) |
| palette_json | TEXT NOT NULL | JSON-массив HEX-цветов палитры |
| target_json | TEXT NOT NULL | JSON-объект `{tri_id: color_idx}` — целевой паттерн |
| shuffle_json | TEXT NOT NULL | JSON-массив ходов перемешивания `[{pivot, turn}]` |
| optimal_moves | INTEGER NOT NULL | Оптимальное число ходов (= количество shuffle) |

#### `progress` — Прогресс (лучший результат)

| Колонка | Тип | Описание |
|---------|-----|----------|
| user_id | INTEGER NOT NULL FK→users | Пользователь |
| level_id | INTEGER NOT NULL FK→levels | Уровень |
| completed | INTEGER NOT NULL DEFAULT 0 | 1 = пройден хотя бы раз |
| best_moves | INTEGER NULL | Лучший результат (минимум ходов) |
| best_time_s | REAL NULL | Время лучшего прохождения (сек) |
| **PK** | (user_id, level_id) | Составной первичный ключ |

#### `runs` — История прохождений

| Колонка | Тип | Описание |
|---------|-----|----------|
| id | INTEGER PK AUTOINCREMENT | ID прохождения |
| user_id | INTEGER NOT NULL FK→users | Пользователь |
| level_id | INTEGER NOT NULL FK→levels | Уровень |
| moves | INTEGER NOT NULL | Число ходов в этом прохождении |
| time_s | REAL NOT NULL | Время прохождения (сек) |
| moves_json | TEXT NOT NULL | JSON-массив ходов `[{pivot, direction}]` |
| created_at | TEXT NOT NULL DEFAULT datetime('now') | Временная метка UTC |

#### `email_tokens` — Токены верификации email

| Колонка | Тип | Описание |
|---------|-----|----------|
| token | TEXT PK | UUID-токен верификации |
| user_id | INTEGER NOT NULL FK→users | Пользователь |
| created_at | TEXT NOT NULL DEFAULT datetime('now') | Время создания |

### 4.3 ER-диаграмма

```
users 1──┬──N progress
         │
         ├──N runs
         │
         └──N email_tokens

levels 1──┬──N progress
          │
          └──N runs
```

### 4.4 Формат хранения данных в JSON-колонках

**`palette_json`** — массив HEX-цветов:
```json
["#0f172a", "#ef4444"]
```

**`target_json`** — карта цветов треугольников:
```json
{
  "t_-1_0_u": 0,
  "t_-1_0_d": 1,
  "t_0_-1_u": 0,
  "t_0_-1_d": 1,
  "t_0_0_u": 0,
  "t_0_0_d": 1
}
```

**`shuffle_json`** — последовательность ходов перемешивания:
```json
[
  {"pivot": "p_0_0", "turn": 1},
  {"pivot": "p_0_0", "turn": 1}
]
```

**`moves_json`** (в `runs`) — запись ходов игрока:
```json
[
  {"pivot": "p_0_0", "direction": -1},
  {"pivot": "p_0_0", "direction": -1}
]
```

---

## 5. Бэкенд (Python / FastAPI)

### 5.1 Модуль `main.py` — HTTP API

Все эндпоинты находятся в одном файле. FastAPI-приложение также раздаёт статику.

#### Аутентификация

- **In-memory сессии**: словарь `sessions: Dict[str, dict]` хранит `token → {user_id, username, display_name, lang}`
- Токен — `uuid4().hex`, передаётся в httpOnly cookie `session`
- Проверка через `_get_user(request)` / `_require_user(request)`
- Хеширование паролей: `SHA-256` с фиксированной солью `hexaspy_proto_salt`

#### Эндпоинты

| Метод | URL | Описание | Авторизация |
|-------|-----|----------|-------------|
| POST | `/api/login` | Вход: username + password → cookie. Отказ если verified=0 | Нет |
| POST | `/api/logout` | Выход: удаление cookie и сессии | Нет |
| GET | `/api/me` | Текущий пользователь (user_id, username, display_name, lang) | Cookie |
| POST | `/api/register` | Регистрация: username, email, password, display_name | Нет |
| GET | `/api/verify` | Email-верификация по токену (?token=…) → HTML-ответ | Нет |
| GET | `/api/levels` | Список уровней + difficulty, colorCount, pivotCount | Cookie |
| GET | `/api/levels/{id}` | Полные данные уровня (паттерн, палитра, shuffle) | Cookie |
| POST | `/api/game/start` | Начать уровень: сервер применяет shuffle к target → current | Cookie |
| POST | `/api/game/complete` | Завершить уровень: сохранить run + обновить progress | Cookie |
| GET | `/api/records/{level_id}` | Таблица рекордов уровня (?my=1 для фильтрации) | Cookie |
| GET | `/api/runs/{run_id}` | Данные одного прохождения (для replay) | Cookie |
| GET | `/api/profile` | Профиль текущего пользователя | Cookie |
| PUT | `/api/profile` | Обновить профиль (язык) | Cookie |
| GET | `/{path:path}` | SPA fallback → `static/index.html` | Нет |
| MOUNT | `/static` | Раздача статических файлов | Нет |

#### Pydantic-модели запросов

```python
class LoginRequest:      username: str, password: str
class RegisterRequest:   username: str, email: str, password: str, display_name: str
class StartRequest:      level_id: int
class CompleteRequest:   level_id: int, moves: int, time_s: float, moves_json: list
class ProfileRequest:    lang: str
```

### 5.2 Модуль `database.py` — Доступ к данным

Асинхронный доступ через `aiosqlite`. Каждая операция открывает и закрывает соединение (прототипный подход).

| Функция | Описание |
|---------|----------|
| `get_user_by_name(username)` | Поиск пользователя по логину |
| `get_user_by_id(user_id)` | Поиск пользователя по ID |
| `get_user_by_email(email)` | Поиск пользователя по email |
| `create_user(username, email, pw_hash, display_name)` | Создать пользователя (verified=0), вернуть user_id |
| `verify_user(user_id)` | Установить verified=1 |
| `update_user_lang(user_id, lang)` | Обновить предпочтительный язык |
| `get_levels_list()` | Список уровней (id, slug, name, board_size, optimal_moves, palette_json) |
| `get_level(level_id)` | Полные данные уровня с распарсенным JSON |
| `get_progress(user_id)` | Прогресс пользователя по всем уровням |
| `save_progress(user_id, level_id, moves, time_s)` | Upsert: вставить или обновить лучший результат |
| `save_run(user_id, level_id, moves, time_s, moves_json)` | Сохранить запись прохождения, вернуть run_id |
| `get_runs(level_id, user_id=None)` | Список прохождений (сортировка: moves ASC, time ASC) |
| `get_run_by_id(run_id)` | Полные данные одного прохождения (для replay) |
| `save_email_token(token, user_id)` | Сохранить токен верификации |
| `get_email_token(token)` | Получить данные токена |
| `delete_email_token(token)` | Удалить использованный токен |

### 5.3 Модуль `hex_geometry.py` — Геометрия сетки

Реализует математику гексагональной треугольной сетки.

**Координатная система**: осевая (axial) — вершина `(p, q)` → пиксель `(p + q/2, q·√3/2) × scale`.

**Ключевые понятия**:
- **boardSize N** — «размер поля» из геймдизайна. Решёточная сторона `S = N - 1`
- **Треугольник `(p, q, orient)`** — ориентация `'u'` (вершиной вверх) или `'d'` (вершиной вниз)
- **Pivot `(p, q)`** — внутренняя вершина, вокруг которой можно вращать 6 соседних треугольников
- **Кольцо вращения** — 6 треугольников вокруг pivot в порядке CW с 12 часов

| Функция | Описание |
|---------|----------|
| `enumerate_triangles(N)` | Все треугольники поля → `[(p, q, orient), …]` |
| `enumerate_pivots(N)` | Все точки вращения → `[(p, q), …]` |
| `tri_id(p, q, o)` / `pivot_id(p, q)` | Строковые идентификаторы: `t_-1_0_u`, `p_0_0` |
| `get_pivot_ring(p, q)` | 6 треугольников вокруг вершины (CW) |
| `vertex_to_pixel(p, q, scale, cx, cy)` | Координаты вершины → пиксели |
| `triangle_vertices_px(…)` | 3 пиксельные вершины треугольника |
| `triangle_center_px(…)` | Центр треугольника (для паттернов) |
| `build_board_data(N)` | Полный набор геометрии для клиента |

**Формулы количества элементов для поля размера N (S = N-1)**:

| N | S | Треугольников | Pivots |
|---|---|---------------|--------|
| 2 | 1 | 6 | 1 |
| 3 | 2 | 24 | 7 |
| 4 | 3 | 54 | 19 |

Формула: треугольников = `6·S²`, pivots = `3·R² + 3·R + 1` где `R = S - 1`.

### 5.4 Модуль `game_logic.py` — Игровая механика

| Функция | Описание |
|---------|----------|
| `make_color_map(N, default)` | Создать карту цветов (все одного цвета) |
| `rotate(color_map, p, q, dir)` | Вращение: CW (+1) или CCW (-1) на 60°. Мутирует словарь |
| `shuffle_board(color_map, N, count, rng)` | Перемешивание случайными вращениями |
| `check_solved(current, target)` | Проверка победы: текущее == целевое |
| `count_correct(current, target)` | Число совпадающих треугольников |

**Механика вращения**: 6 цветов кольца циклически сдвигаются на 1 позицию.
- CW: `[a,b,c,d,e,f] → [f,a,b,c,d,e]`
- CCW: `[a,b,c,d,e,f] → [b,c,d,e,f,a]`

### 5.5 Модуль `email_service.py` — Отправка email

Асинхронная отправка email-верификации через `aiosmtplib`.

**Конфигурация** — переменные окружения (или `.env` файл):

| Переменная | По умолчанию | Описание |
|------------|-------------|----------|
| `SMTP_HOST` | smtp.gmail.com | SMTP-сервер |
| `SMTP_PORT` | 587 | Порт (STARTTLS) |
| `SMTP_USER` | — | Логин SMTP |
| `SMTP_PASS` | — | Пароль / App Password |
| `SMTP_FROM` | noreply@hexaspy.example.com | Адрес отправителя |
| `BASE_URL` | http://localhost:8000 | Базовый URL для ссылки верификации |

| Функция | Описание |
|---------|----------|
| `send_verification_email(to_email, token)` | Отправить HTML-письмо с кнопкой «Подтвердить email» |

### 5.6 Модуль `seed_data.py` — Инициализация

#### Программная генерация 50 уровней

Уровни генерируются функцией `_generate_levels()` автоматически по **кривой сложности**, разбитой на 10 тиров:

| Тир | Уровни | N | Цветов | Shuffle | Pivots |
|-----|--------|---|--------|---------|--------|
| 1 | 1–5 | 2 | 2 | 2–4 | 1 |
| 2 | 6–12 | 3 | 2 | 3–6 | 7 |
| 3 | 13–20 | 3 | 3 | 5–8 | 7 |
| 4 | 21–25 | 4 | 2 | 6–10 | 19 |
| 5 | 26–30 | 4 | 3 | 8–12 | 19 |
| 6 | 31–35 | 4 | 4 | 10–14 | 19 |
| 7 | 36–40 | 5 | 3 | 10–14 | 37 |
| 8 | 41–45 | 5 | 4 | 12–16 | 37 |
| 9 | 46–48 | 6 | 4 | 14–18 | 61 |
| 10 | 49–50 | 6 | 5 | 16–20 | 61 |

Каждый уровень получает:
- `slug` = `op_NNN` (трёхзначный номер)
- `name` = `"Operation {кодовое_слово}"` из массива 50 шпионских слов
- `shuffleSeed` = `1000 + i * 7` (детерминистично)
- `pattern` — циклически из `alternating`, `sectors`, `rings`, `flower`
- `paletteIdx` — подмножество палитры для нужного числа цветов (циклически из предопределённых наборов)

#### Категории сложности (difficulty)

Сервер вычисляет категорию для каждого уровня по `boardSize` и `shuffleCount`:

| Категория | Условие | Badge | Цвет |
|-----------|---------|-------|------|
| training | N ≤ 2 | UNCLASSIFIED | cyan |
| beginner | N=3, shuffle ≤ 6 | CONFIDENTIAL | жёлтый |
| intermediate | N=3/shuffle>6 или N=4/shuffle≤10 | SECRET | оранжевый |
| advanced | N=4/shuffle>10 или N=5 | TOP SECRET | красный |
| expert | N ≥ 6 | ULTRA | magenta |

#### Генерация паттернов

| Паттерн | Алгоритм |
|---------|----------|
| `alternating` | Чередование по углу от центра |
| `rings` | Цвет по расстоянию до центра |
| `sectors` | Деление на N равных секторов |
| `flower` | Центр + лепестки чередуются |

#### Валидация паттернов

Каждый уровень имеет поле `minColors` (минимум 2). После генерации паттерна проверяется `_validate_pattern()`. Если основной паттерн не обеспечивает нужное число цветов — fallback-цепочка: `sectors → alternating`. Финальный `assert` гарантирует минимум 2 цвета.

#### Генерация shuffle

Детерминистическая (фиксированный seed для каждого уровня). Гарантирует отсутствие немедленной отмены: если тот же pivot выбран подряд, direction повторяется.

#### Тестовые пользователи

| Логин | Пароль | Позывной |
|-------|--------|----------|
| agent007 | hexaspy | Agent James |
| cipher42 | puzzle99 | Cipher Master |
| shadow13 | stealth | Shadow Walker |

---

## 6. Фронтенд (Vanilla JS)

### 6.1 Архитектура

Все JS-модули — **IIFE** (Immediately Invoked Function Expression), экспортируют глобальные объекты. Порядок загрузки в `index.html`:

```
HexGeo → I18n → Api → Renderer → Game → App
```

### 6.2 Модуль `hex_geometry.js` (HexGeo)

Полное зеркало серверного `hex_geometry.py`. Дублирование необходимо, потому что клиент рендерит поле и выполняет вращения локально без обращения к серверу.

Публичный API идентичен серверному модулю + клиентские функции:
- `rotateColors(colorMap, p, q, dir)` — вращение на клиенте
- `checkSolved(current, target)` — проверка победы
- `countCorrect(current, target)` — подсчёт совпадений
- `buildBoardData(N)` — сборка геометрии для replay

### 6.3 Модуль `i18n.js` (I18n)

Клиентская система интернационализации.

**Поддерживаемые языки**: `ru`, `en`, `es`, `fr`

**Механизм**:
1. Словарь `dict` содержит ~50 ключей перевода, каждый — объект `{ru, en, es, fr}`
2. HTML-элементы размечаются атрибутами:
   - `data-i18n="key"` — заменяет `textContent`
   - `data-i18n-placeholder="key"` — заменяет `placeholder`
   - `data-i18n-title="key"` — заменяет `title`
3. Функция `applyI18n()` обходит все размеченные элементы и применяет переводы
4. Текущий язык сохраняется в `localStorage('hexaspy_lang')`
5. При логине язык из профиля (БД) перезаписывает localStorage

| Метод | Описание |
|-------|----------|
| `t(key)` | Получить перевод по ключу для текущего языка |
| `setLang(lang)` | Установить язык + localStorage |
| `getLang()` | Текущий язык |
| `getLangs()` | Объект всех языков с метками и флагами |
| `init(defaultLang)` | Инициализация: приоритет default → localStorage → 'ru' |

### 6.4 Модуль `api.js` (Api)

Обёртки над `fetch()`. Все запросы используют `credentials: 'same-origin'` для передачи cookie.

| Метод | HTTP | URL |
|-------|------|-----|
| `login(u, p)` | POST | `/api/login` |
| `logout()` | POST | `/api/logout` |
| `me()` | GET | `/api/me` |
| `levels()` | GET | `/api/levels` |
| `level(id)` | GET | `/api/levels/{id}` |
| `start(id)` | POST | `/api/game/start` |
| `complete(id, moves, timeS, movesJson)` | POST | `/api/game/complete` |
| `records(levelId, my)` | GET | `/api/records/{id}` |
| `run(runId)` | GET | `/api/runs/{id}` |
| `profile()` | GET | `/api/profile` |
| `updateProfile(data)` | PUT | `/api/profile` |

### 6.5 Модуль `renderer.js` (Renderer)

Canvas-рендеринг с анимациями.

| Функция | Описание |
|---------|----------|
| `fitBoard(canvas, N)` | Вычислить `{scale, cx, cy}` для вписывания поля в canvas |
| `drawTriangle(ctx, p, q, orient, color, …)` | Отрисовка одного треугольника |
| `drawHighlight(ctx, ringIds, …)` | Подсветка выбранного pivot (голубое свечение) |
| `renderBoard(canvas, triIds, colorMap, palette, fit)` | Полная отрисовка поля |
| `renderTarget(canvas, triIds, targetMap, palette, N)` | Мини-карта цели |
| `animateRotation(canvas, …, dir, N)` | Анимация поворота на 60° (Promise, 180мс, ease-in-out) |

**Алгоритм `fitBoard`**: вычисляет bounding box всех вершин шестиугольника, добавляет padding 12%, и вычисляет scale как `min(scaleX, scaleY)`. Центр `(cx, cy)` — смещение решёточного начала координат.

**Анимация**: `requestAnimationFrame` + CSS-подобный easing. Статичные треугольники рисуются неподвижно, вращаемые — через `ctx.translate(pivot) → ctx.rotate(angle) → ctx.translate(-pivot)`.

### 6.6 Модуль `game.js` (Game)

Управление состоянием текущей игровой сессии.

**State**:
```javascript
{
  levelId,          // ID уровня
  boardSize,        // Размер поля N
  palette,          // Массив HEX-цветов
  target,           // {tri_id: color_idx} — целевое состояние
  current,          // {tri_id: color_idx} — текущее состояние
  geometry,         // {triangles, pivots, pivotRings}
  optimalMoves,     // Оптимальное число ходов
  moveCount,        // Счётчик ходов
  moveHistory,      // [{pivot, direction}] — запись ходов для replay
  startTime,        // Date.now() начала
  selectedPivot,    // Выбранный pivot (строка p_X_Y или null)
  animating,        // Блокировка ввода во время анимации
}
```

| Метод | Описание |
|-------|----------|
| `start(levelId)` | Загрузить уровень через API, инициализировать state |
| `selectPivot(pivotStr)` | Выбрать точку вращения |
| `clearSelection()` | Снять выбор |
| `doRotate(dir, callback)` | Анимировать и применить вращение. Возвращает `'solved'` при победе |
| `reportComplete()` | Отправить результат на сервер (moves, time, moveHistory) |
| `reset()` | Сбросить состояние |

### 6.7 Модуль `app.js` (App)

Главный модуль SPA: роутинг экранов, обработка пользовательского ввода, интеграция всех подсистем.

**Экраны** (переключаются через `showScreen`):
1. `#screen-login` — вход
2. `#screen-register` — регистрация нового пользователя
3. `#screen-verify-sent` — «Проверьте почту» (после регистрации)
4. `#screen-menu` — список уровней (фильтры + пагинация)
5. `#screen-game` — игра
6. `#screen-records` — таблица рекордов
7. `#screen-profile` — профиль агента
8. `#screen-win` — победа

**Управление в игре**:
- **Мышь**: клик по canvas → поиск ближайшего pivot (порог 0.75 × scale)
- **Клавиатура**: `Q/Й` — CCW, `E/У` — CW

---

## 7. Потоки данных

### 7.1 Запуск уровня

```
Пользователь → клик по карточке
  → App.startLevel(levelId)
    → Api.start(levelId)    → POST /api/game/start
      → Сервер: db.get_level() → target + shuffleMoves
      → Сервер: apply rotate() к target → shuffled (current)
      → Ответ: {boardSize, palette, target, current, optimalMoves, geometry}
    → Game.start() — сохранить state
    → Renderer.renderBoard() — отрисовать
```

### 7.2 Ход игрока

```
Пользователь → клик по canvas + клавиша Q/E
  → handleCanvasClick → pixelToNearestPivot → selectPivot
  → handleRotate(direction)
    → Game.doRotate(direction)
      → moveHistory.push({pivot, direction})
      → Renderer.animateRotation() — анимация 180мс
      → HexGeo.rotateColors() — применить мутацию
      → moveCount++
      → HexGeo.checkSolved() — проверка
    → если solved:
      → Game.reportComplete()
        → Api.complete(levelId, moves, time, moveHistory)
          → POST /api/game/complete
            → db.save_run()     — сохранить запись прохождения
            → db.save_progress() — обновить best если лучше
      → showWin()
```

### 7.3 Replay

```
Экран рекордов → клик "Replay" → startReplay(runId)
  → Api.run(runId) → GET /api/runs/{runId} → {movesJson, levelId, …}
  → Api.level(levelId) → target + shuffleMoves
  → Клиент: apply shuffle к target → начальное состояние
  → replayLoop():
    → для каждого хода из movesJson:
      → Renderer.animateRotation() — визуальная анимация
      → HexGeo.rotateColors() — применить ход
      → задержка (настраивается слайдером 100-2000мс)
```

### 7.4 Смена языка

```
Пользователь → выбор в <select> на любом экране
  → I18n.setLang(code) → сохранить в localStorage
  → applyI18n() — обойти все data-i18n элементы, обновить тексты
  → если меню — перерисовать карточки уровней

Через профиль (сохранение в БД):
  → PUT /api/profile {lang: 'en'}
  → db.update_user_lang() — запись в users.lang
  → при следующем логине: login response → user.lang → I18n.init(lang)
```

---

## 8. Система уровней

### 8.1 Определения уровней (50 уровней)

Уровни генерируются программно функцией `_generate_levels()` в `seed_data.py`. Подробная таблица тиров и кривая сложности описаны в разделе 5.5. Общий диапазон параметров:

- **boardSize**: 2 – 6
- **Цвета**: 2 – 5
- **Shuffle**: 2 – 20
- **Pivots**: 1 – 61

Каждый уровень получает уникальное «кодовое слово» из списка 50 шпионских терминов.

### 8.2 Цветовая палитра

8 цветов из дизайн-дока, используются по индексам:

| Индекс | HEX | Название |
|--------|-----|----------|
| 0 | #0f172a | Полночь |
| 1 | #ef4444 | Алый |
| 2 | #f97316 | Янтарь |
| 3 | #eab308 | Золото |
| 4 | #22c55e | Нефрит |
| 5 | #14b8a6 | Бирюза |
| 6 | #3b82f6 | Кобальт |
| 7 | #a855f7 | Аметист |

### 8.3 Процесс создания уровня

1. Определить `boardSize`, набор цветов (`paletteIdx`), тип паттерна
2. `_gen_pattern()` — сгенерировать целевое расположение цветов
3. `_validate_pattern()` — проверить что >= minColors цветов используется
4. Если невалидно → fallback: sectors → alternating
5. `_generate_shuffle()` — сгенерировать детерминистическую последовательность ходов (seed)
6. `optimalMoves = shuffleCount` — оптимум == число shuffle-ходов

### 8.4 Фильтры и пагинация меню

Для работы с 50 уровнями реализованы:

**Серверные данные** (`GET /api/levels` возвращает для каждого уровня):
- `difficulty` — категория сложности (training / beginner / intermediate / advanced / expert)
- `colorCount` — число цветов в палитре уровня
- `pivotCount` — число точек вращения (вычисляется из boardSize)

**Клиентская фильтрация** (в `app.js`):
- По **сложности** — `<select>` с 5 категориями
- По **статусу** — Все / Пройдено / Не пройдено
- По **названию** — текстовый поиск

**Пагинация**: 12 уровней на страницу, кнопки `←` / `→`, индикатор `X / Y`

---

## 9. Визуальная тема

### Тема «Dark Intel»

CSS-переменные в `:root`:

| Переменная | Значение | Назначение |
|------------|----------|------------|
| `--bg` | #0a0f1a | Основной фон |
| `--bg-card` | #111827 | Фон карточек и панелей |
| `--bg-input` | #1e293b | Фон полей ввода |
| `--border` | #1e293b | Цвет границ |
| `--text` | #e2e8f0 | Основной текст |
| `--text-dim` | #94a3b8 | Приглушённый текст |
| `--accent` | #22d3ee | Акцентный (cyan) |
| `--accent2` | #34d399 | Вторичный акцент (зелёный, для пройденных) |
| `--danger` | #ef4444 | Ошибки |
| `--gold` | #eab308 | Звёзды рейтинга |

---

## 10. Безопасность (прототип)

| Аспект | Текущая реализация | Примечание для продакшена |
|--------|-------------------|--------------------------|
| Хранение паролей | SHA-256 + фиксированная соль | Заменить на bcrypt/argon2 |
| Сессии | In-memory словарь | Redis / JWT |
| CSRF | Нет защиты | Добавить CSRF-токены |
| Валидация ходов | Нет серверной проверки | Верифицировать каждый ход на сервере |
| Rate limiting | Нет | Добавить для login/API |
| HTTPS | Нет | Обязательно для продакшена |

---

## 11. Деплой

### Windows (разработка)

```bat
# start.bat
python -m server.seed_data
python -m uvicorn server.main:app --host 0.0.0.0 --port 8000
```

### Ubuntu (деплой)

```bash
# run.sh
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python -m server.seed_data
uvicorn server.main:app --host 0.0.0.0 --port 8000
```

Порт по умолчанию: **8000**. Доступ: `http://localhost:8000`.

---

## 12. Добавление нового уровня

Уровни генерируются программно. Для добавления:

1. В `server/seed_data.py`:
   - Добавить «кодовое слово» в `_CODE_WORDS`
   - Расширить `_TIER_RANGES` и `_TIERS` или изменить диапазоны
   - При необходимости добавить новый паттерн в `_gen_pattern()` и `_PATTERNS`
2. Запустить `python -m server.seed_data` для пересоздания БД
3. Категория сложности вычисляется автоматически по `boardSize` + `shuffleCount` (см. `_classify_difficulty()` в `main.py`)

---

## 13. Добавление нового языка

1. В `static/js/i18n.js`:
   - Добавить код в объект `LANGS`: `de: { label: 'Deutsch', flag: '🇩🇪' }`
   - Добавить перевод `de` в каждый ключ словаря `dict`
2. В `server/main.py`: добавить код в `VALID_LANGS`
3. Готово — селекторы и профиль подхватят автоматически
