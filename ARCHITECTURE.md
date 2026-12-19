# Slonopotam — архитектура клиента Fediverse на Tauri 2

Slonopotam — десктопный клиент Fediverse (Mastodon API) на Tauri 2:
**Rust ведёт протокол** (HTTP, OAuth2, WebSocket-стриминг, секреты, кэш),
**статический фронтенд** (чистые ES-модули, без npm и сборщика) только
рисует интерфейс в дизайн-языке libadwaita. Документ описывает устройство
проекта так, чтобы его было легко читать, поддерживать и модифицировать.

---

## 1. Принципы

1. **Протокол и секреты — в Rust.** HTTP, OAuth, токены, WS-стриминг и кэш
   живут на Rust-стороне. Фронтенд не знает про токены и URL инстансов.
2. **IPC-контракт — единственная граница.** Все команды и события перечислены
   в двух местах (`frontend/src/core/ipc.js` ↔ `src-tauri/src/commands/` +
   `events.rs`). Это то, что делает проект читаемым: читая контракт, понимаешь
   всю систему.
3. **Внешний вид = libadwaita.** CSS-токены и компоненты Adwaita (цвета, pill,
   headerbar, toast, dialog, switch) в `styles/adwaita.css`; layout-брейкпоинты:
   670px и 550sp.
4. **Без сборки и npm**: чистые ES-модули, статика; `frontendDist` указывает на
   `frontend/` напрямую.
5. **Один источник правды по бэкендам.** Отличия реализаций Fediverse
   (Mastodon/Glitch/Pleroma/Akkoma/Gotosocial…) — только в `api/compat.rs`;
   ни в endpoints, ни во фронтенде ветвления «если pleroma» нет.

---

## 2. Дерево проекта

```
slonopotam/
├── README.md, ARCHITECTURE.md, RUSTUP.md
├── Cargo.toml                        # workspace: members = ["src-tauri"]
├── assets/app-icon.png               # исходник иконки (1024px) → cargo tauri icon
├── .github/workflows/                # linux.yml, windows.yml, macos.yml
└── src-tauri/
    ├── Cargo.toml                    # tauri 2, reqwest(rustls), tokio-tungstenite,
    │                                 # keyring, tauri-plugin-{opener,notification,
    │                                 # single-instance}, url, thiserror…
    ├── build.rs, tauri.conf.json     # frontendDist "../frontend", devUrl, CSP
    ├── desktop-template.mustache     # .desktop с X-GNOME-UsesNotifications
    ├── capabilities/default.json     # core:default + opener + notification
    ├── icons/                        # генерируются: cargo tauri icon assets/app-icon.png
    └── src/
        ├── main.rs                   # { slonopotam_lib::run() }
        ├── lib.rs                    # Builder: плагины, single-instance,
        │                             # on_window_event (скрытие вместо закрытия),
        │                             # invoke_handler — все IPC здесь
        ├── state.rs                  # AppState { http, accounts, streams, settings, cache… }
        ├── error.rs                  # AppError {code,message}; 401/403/404/422/429/5xx
        ├── events.rs                 # имена Tauri-событий (STREAM_EVENT)
        ├── settings.rs               # settings.json в app data dir
        ├── cache.rs                  # дисковый кеш первой страницы лент по аккаунту
        ├── api/
        │   ├── models/               # serde-структуры Mastodon API (camelCase):
        │   │   └── account.rs status.rs notification.rs instance.rs search.rs
        │   ├── json_case.rs          # ЕДИНСТВЕННАЯ точка нормализации JSON инстансов:
        │   │                         # snake_case → camelCase + выкидывание null-ключей
        │   ├── pagination.rs         # RFC 5988 Link header → {next, prev}
        │   └── compat.rs             # детект бэкенда (nodeinfo + version string),
        │                             # features (quotePosting, emojiReactions,
        │                             # groupNotifications…), выбор endpoint'а реакций
        ├── auth/
        │   ├── oauth.rs              # /api/v1/apps → authorize (ручной код, OOB)
        │   │                         # → /oauth/token → verify_credentials; /oauth/revoke
        │   └── store.rs              # аккаунты: keyring + зеркало accounts.private.json(0600)
        ├── net/
        │   ├── mod.rs                # reqwest-хелперы: Bearer, Link-header, типизация ошибок
        │   └── endpoints/            # по домену: timelines, statuses, accounts,
        │                             # notifications, search, instance, media
        ├── streams/
        │   ├── hub.rs                # один WS на topic, keepalive 30с, backoff 1→6с,
        │   │                         # фан-аут в `stream-event`; хук для уведомлений
        │   ├── bg.rs                 # постоянная подписка `user` (фоновый режим)
        │   └── notify.rs             # desktop-уведомления из WS-событий
        └── commands/                 # тонкие #[tauri::command]-фасады по доменам
            ├── accounts.rs  timelines.rs  statuses.rs  notifications.rs
            ├── search.rs    settings.rs   streams.rs    ui.rs   media.rs
└── frontend/                         # статика, ES-модули, без сборщика
    ├── index.html                    # каркас: #app + сайдбар + nav-stack + toast-layer
    ├── devmock.html / devmock.js     # браузерный мок IPC (проверка UI без Rust)
    ├── scripts/check-imports.mjs     # статическая проверка импортов ES-модулей
    ├── styles/
    │   ├── adwaita.css               # токены Adwaita (светлая/тёмная по prefers-color-scheme)
    │   ├── layout.css                # split-view, nav-stack, ViewSwitcher, breakpoints
    │   └── components.css            # карточка статуса, композер, thread-дерево, pill…
    └── src/
        ├── main.js                   # bootstrap, хоткеи, вкладки
        ├── core/
        │   ├── ipc.js                # единственный импорт invoke/listen; обёртки команд
        │   ├── nav.js                # стек страниц: push/pop/goHome, slide, swipe-back
        │   ├── store.js              # реактивный стор: accounts, settings, unread badge
        │   ├── sidebar.js            # строка аккаунта, места, compose
        │   ├── html.js               # санитайзер + рендер HTML поста (mentions, emoji)
        │   ├── time.js               # относительные даты + глобальный тик 60с
        │   └── util.js               # el(), toast, confirmDialog, escape
        ├── views/
        │   ├── base.js               # header + состояния (loading/empty/error) + scroll
        │   ├── main.js               # вкладки Home / Notifications / …
        │   ├── timeline.js           # БАЗА: pagination, stream-подписка, очередь новых
        │   │                         # постов, pull-to-refresh
        │   ├── timelines.js          # подклассы: Home/Local/Federated/Tag/…
        │   ├── thread.js             # ДРЕВОВИДНЫЙ тред (см. §5.1)
        │   ├── notifications.js  profile.js  search.js  welcome.js
        ├── widgets/
        │   ├── status.js             # карточка поста: CW, вложения, действия, optimistic
        │   ├── actions-row (в status.js)  attachments.js  poll.js
        │   ├── notification.js       # таблица kind → {icon, text}
        │   └── composer.js           # диалог создания поста: CW, видимость, счётчик,
        │                             # медиа (pick → upload → alt-text → media_ids)
        └── dialogs/
            ├── new-account.js        # домен → instance info → authorize → ручной код
            └── settings.js           # live updates, фон, уведомления, видимость, Quit
```

---

## 3. IPC-контракт (главный артефакт для читаемости)

**Commands (JS → Rust):**

| Команда | Параметры → Возврат |
|---|---|
| `accounts_list()` | → `{accounts: AccountPublic[], active: uuid}` |
| `accounts_add_begin {instance}` | → `{sessionId, authorizeUrl, instanceTitle, backend}` |
| `accounts_add_finish {sessionId, code}` | → `AccountPublic` (сохранён в keyring+файл) |
| `accounts_switch {uuid}` / `accounts_remove {uuid}` | |
| `account_fetch {id}` / `relationships_fetch {ids[]}` / `relationship_modify {id, action}` | |
| `timeline_fetch {kind, param?, maxId?, minId?}` | → `{items: Status[], nextLink}` |
| `timeline_cache_fetch {kind, param?}` | → `Status[]` с диска (мгновенный первый рендер) |
| `status_get {id}` | → `{ancestors, status, descendants}` для треда |
| `status_create {params}` / `status_delete {id}` | params: status, spoilerText, visibility, inReplyToId, language, **mediaIds[]** |
| `media_upload {path, description?}` | → `Attachment`; Rust читает файл и льёт multipart в `POST /api/v1/media` |
| `media_update {id, description}` | → `Attachment`; alt-текст (`PUT /api/v1/media/{id}`) |
| `plugin:dialog\|open {options}` | нативный файловый пикер (плагин dialog, без своей обёртки) |
| `status_favourite/reblog/bookmark {id, on}` | → обновлённый `Status` |
| `notifications_list {page?}` / `notifications_mark_read()` | |
| `search {q, type?, resolve?}` | → `{accounts, statuses, hashtags}` |
| `settings_get()` / `settings_set {settings}` | |
| `streams_subscribe {topic}` / `streams_unsubscribe {topic}` | topic = `user`, `user:notification`, `public`, `hashtag`, … |
| `open_external {url}` | только http(s) |
| `app_quit()` | явный выход (в фоновом режиме крестик только прячет окно) |

**Events (Rust → JS):**

| Событие | Payload | Кто слушает |
|---|---|---|
| `stream-event` | `{topic, event, payload}` — как отдаёт Mastodon streaming API | активные view, стор (бейдж) |

Правила:

- **команды — фасад без бизнес-логики**; вся маршрутизация бэкендов — в
  `api/compat.rs`; фронт вызывает одинаково для всех инстансов;
- каждый эндпоинт помечен комментарием `// ipc: <домен>` в трёх
  синхронизированных местах: `endpoints/*.rs`, `commands/*.rs`, `ipc.js`;
- **нормализация JSON — одна точка** (`api/json_case.rs`): инстансы отдают
  snake_case, а модели и весь контракт — camelCase; `null`-ключи выкидываются,
  иначе `#[serde(default)]` не принимает явный `null` (ломает пагинацию);
- streaming-события доставляются как есть (`payload` — JSON-строка от
  Mastodon), клиент сам парсит при необходимости.

---

## 4. Поток данных

```
действий UI → ipc.js → commands/* → endpoints/* → net::хелперы (reqwest)
            → api/json_case.rs → serde models (camelCase) → JSON → view → DOM

WS: streams/hub.rs (tokio-tungstenite) ──emit "stream-event"──>
    активная view: новый пост сверху; если прокрутил ниже 100px —
    очередь + счётчик «N новых»; status.update → замена карточки;
    delete → удаление; параллельно streams/notify.rs → desktop-уведомления

optimistic: действия на карточке меняют UI сразу, при ошибке — откат + toast
```

---

## 5. Ключевые решения

### 5.1 Thread — дерево ответов

`views/thread.js` строит из плоского `/context` (ancestors + status +
descendants) настоящее **дерево по `inReplyToId`** и рендерит DFS: ответ
всегда сразу под родителем, отступ `calc(var(--td) * var(--thread-indent))`
(22px, на узких экранах 12px). Ответ на предка выше корня остаётся уровнем 0;
есть защита от циклов; `MAX_DEPTH = 6` с поджатием отступа.

### 5.2 Сессия переживает перезагрузку

`auth/store.rs` пишет аккаунты в **оба** места: OS-keyring и файл
`accounts.private.json` (0600) в app data dir. Причина: GNOME с auto-login
держит `login` keyring залоченным, чтение после ребута падает даже когда
запись удалась. При загрузке сначала keyring, потом файл; миграция — каждое
стартое пересохраняет оба. Секреты в кеш (`cache/`) не пишутся никогда.

### 5.3 Мгновенный первый рендер

`cache.rs` хранит последнюю первую страницу каждой ленты (по uuid аккаунта);
при старте view рисует из кеша (`timeline_cache_fetch`), затем заменяет живым
ответом. Кеш чистится при удалении аккаунта.

### 5.4 Фоновый режим и уведомления

- Крестик окна не убивает процесс: `CloseRequested` перехватывается и окно
  прячется (`backgroundMode`, по умолчанию вкл).
- `streams/bg.rs` держит одну постоянную подписку на `user`-поток активного
  аккаунта — WebSocket не рвётся при скрытом окне.
- `streams/notify.rs` шлёт системное уведомление на
  `mention/favourite/reblog/follow/follow_request/emoji_reaction`
  (для actor-событий имя резолвляется через `fetch_account`).
- Повторный запуск не создаёт второй экземпляр: `tauri-plugin-single-instance`
  показывает существующее окно.
- Выход — кнопка «Quit» в настройках (`app_quit`).
- deb: `X-GNOME-UsesNotifications=true`, чтобы GNOME доверял уведомлениям при
  закрытом окне.

### 5.5 Медиа без встроенного плеера

Глубоко интегрированный WebView+GStreamer ведёт себя нестабильно в
AppImage-окружении, поэтому inline-`<video>`/`<audio>` не используются:
видео показывается постером с ▶, аудио — карточкой; клик открывает объект в
системном браузере.

### 5.6 Композиция только в CSS

Раскладка `.view` (flex-column, height) живёт только в CSS: переключение
вкладок сбрасывает `style.display = ''`, и инлайн-стили при этом терялись
(пропадала прокрутка). Классы — BEM-lite (`.status__content`).

### 5.7 Медиа-вложения композера

Пайплайн публикации медиа (как в Tuba, но по нашему IPC-контракту):

1. **Pick**: фронт зовёт `plugin:dialog|open` (таури-плагин dialog,
   `dialog:default` в capabilities) — нативный файловый пикер возвращает
   только **пути**, байты через IPC не ходят.
2. **Upload**: `media_upload {path}` — Rust читает файл, определяет MIME по
   расширению (`endpoints/media.rs::mime_for_ext`, чужие типы отсекаются
   локально) и льёт multipart в `POST /api/v1/media` своим клиентом с
   таймаутом 600с (общий клиент — 30с, для видео мало). Ответ — `Attachment`
   с `id`.
3. **Alt-text**: кнопка ALT у каждой строки вложения → `media_update`
   (`PUT /api/v1/media/{id}`) — описание можно править до публикации.
4. **Post**: `status_create` получает `mediaIds[]` и дописывает их в форму
   как `media_ids[]`. Удалённые из композера вложения инстанс сам
  garbage-collect'ит (unused media TTL) — отдельного delete не нужно.

v1-эндпоинт `/api/v1/media` понимает любой Mastodon-family бэкенд (у
Pleroma/Akkoma нет v2), поэтому ветвления по бэкенду здесь нет.

---

## 6. Внешний вид

- **Палитра Adwaita** CSS-переменными (`--accent: #3584e4`, жёлтый избранного
  `#e5a50a`, зелёный буста `#26a269`…), светлая/тёмная по `prefers-color-scheme`.
- **Карточка статуса**: аватар 42px слева, «Display Name @acct · time» сверху,
  справа иконка-индикатор типа уведомления/ ленточного контекста; сетка
  вложений (1 = полная, до 2×2); строка действий со счётчиками; CW-«pill».
- **HeaderBar**: заголовок по центру, кнопки по краям; на узких экранах —
  кнопка «назад» и нижний ViewSwitcherBar; FAB compose справа-снизу на Home
  (скрывается при скролле вниз).
- Скругления 12px (карточки), 9999px (pill), тени popover — как в Adwaita.
- Шрифт системный; на десктопе Cantarell/Inter.

---

## 7. Безопасность

- CSP без `unsafe-inline` (вся логика в модулях, никаких inline-обработчиков).
- Capabilities: `core:default` + `opener:default` + `notification:default` +
  `dialog:default` (только выбор файлов для медиа-загрузки).
  **Никакого `shell`.** OAuth — с ручным кодом (`urn:ietf:wg:oauth:2.0:oob`),
  deep-link-протокол не регистрируется.
- Токены никогда не покидают Rust: IPC отдаёт только id/uuid аккаунта; при
  загрузке медиа через IPC ходят только **пути** — байты читает и отправляет
  Rust (`commands/media.rs`).
- Файл аккаунтов — plaintext, но 0600 и только в app data dir (осознанный
  компромисс ради переживаемости сессии, см. §5.2); в кеш — только публичные статусы.
- HTML постов санитизируется (`core/html.js`: allowlist тегов, `rel=noopener`,
  запрещены `style`/`on*`/`javascript:`); кастомные эмодзи — только https-URL инстанса.
- `open_external` пропускает только http(s).

---

## 8. Правила сопровождения

1. Новый эндпоинт = `endpoints/<домен>.rs` + `commands/<домен>.rs` (3–10 строк
   фасада) + обёртка в `ipc.js` — три синхронизированных места, помечены
   комментарием `// ipc: <домен>`.
2. Новая view = наследник `timeline.js` или `base.js`; в `core/` не лезть.
3. Каждая serde-модель = зеркало Mastodon API; отличия бэкендов — только
   `compat.rs` (никаких `if backend` в endpoints и в фронте).
4. Иконки перегенерировать целиком: `cargo tauri icon assets/app-icon.png`
   (не править `icon.ico` руками).
5. `.desktop`-шаблон (`src-tauri/desktop-template.mustache`): только литеральные
   валидные значения — `appimagetool` падает на пустых/незарегистрированных полях.
6. Тесты: `cargo test` (21 unit + 3 `#[ignore]` live-тестов против
   публичных инстансов); импорт-чекера фронтенда —
   `node frontend/scripts/check-imports.mjs`.

---

## 9. Дорожная карта

| Milestone | Содержание | Готовность |
|---|---|---|
| **M0 cleanup** | чистый workspace, frontendDist, dev-сервер, capabilities | ✅ |
| **M1 каркас+auth** | nav/split-view/toast, adwaita.css, OAuth (ручной код), keyring+файл, переключение аккаунтов, сайдбар | ✅ |
| **M2 лента** | timeline.js + pagination + home/local/federated, карточка status + optimistic-действия, html.js | ✅ |
| **M3 стриминг+уведомления** | streams hub, очередь новых постов, notifications, бейджи, mark_read | ✅ |
| **M4 композер** | create/delete, CW, visibility, **медиа-upload + alt-text** | ✅ |
| **M5 профиль/поиск/тред** | profile + relationship, thread-дерево, search, хэштеги | ✅ (explore/media-viewer — позже) |
| **M5.5 фон+иконки** | background mode, desktop-уведомления, single-instance, слон-иконка | ✅ |
| **M6 дальше** | conversations, lists, drafts/scheduled, translations, фильтры, темы, реакции-picker | |

Каждый milestone — рабочий релиз (AppImage/deb/MSI/DMG через CI).
