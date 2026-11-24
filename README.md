# Strength Training Planner API 

> **Дисциплина:** Разработка серверных приложений  
> **Лабораторная работа №3:** Создание базового каркаса приложения, архитектура Clean / Layered Architecture и настройка окружения.  
> **Тема проекта:** Проектирование и разработка программного модуля персонального планирования силовой нагрузки.  

---

## 📌 Описание проекта

Проект представляет собой серверную часть платформы для планирования силовых тренировок и управления прогрессией нагрузок для атлетов (по аналогии с сервисом *Boostcamp*).

В рамках данной лабораторной работы реализован базовый каркас приложения согласно принципам **чистой слоистой архитектуры (Clean / Layered Architecture)**, вынесена конфигурация в переменные окружения и реализован отказоустойчивый эндпоинт проверки здоровья сервиса (`/api/v1/health`).

---

## 🏗 Структура проекта

Проект разделен на изолированные слои в соответствии с требованиями лабораторной работы:

```
.
├── cmd/
│   └── app/
│       └── index.ts          # Точка входа в приложение (Composition Root / Bootstrap)
├── internal/
│   ├── config/
│   │   └── config.ts         # Загрузка и валидация переменных окружения из .env
│   ├── controller/
│   │   └── health.controller.ts # Transport / HTTP Layer (обработка запросов, статус-коды)
│   ├── service/
│   │   └── health.service.ts    # Business Logic Layer (Use Cases, расчет аптайма и статуса)
│   └── repository/
│       └── health.repository.ts # Data Access Layer (проверка соединения с хранилищем данных)
├── .env.example              # Публичный шаблон переменных окружения (в репозитории)
├── .env                      # Локальный файл конфигурации (добавлен в .gitignore)
├── .gitignore                # Правила игнорирования файлов в Git
├── ARCHITECTURE.md           # Подробное описание архитектуры и предметной области
├── openapi.yaml              # Спецификация REST API (OpenAPI 3.0)
├── package.json              # Зависимости и скрипты запуска Node.js / TypeScript
├── tsconfig.json             # Настройки компилятора TypeScript
└── README.md                 # Документация проекта
```

---

## ⚙️ Переменные окружения

Конфигурация считывается из файла `.env`. Пример шаблона находится в файле `.env.example`:

| Переменная | Описание | Значение по умолчанию |
|---|---|---|
| `APP_NAME` | Название серверного приложения | `Strength Training Planner API` |
| `APP_ENV` | Среда выполнения (`development`, `production`) | `development` |
| `HTTP_PORT` | Порт прослушивания HTTP | `8080` |
| `APP_VERSION` | Версия сервиса | `1.0.0` |
| `DB_HOST` | Хост базы данных | `localhost` |
| `DB_PORT` | Порт СУБД PostgreSQL | `5432` |
| `DB_NAME` | Имя базы данных | `strength_planner_db` |

---

## 🚀 Быстрый запуск

### 1. Установка зависимостей
```bash
npm install
```

### 2. Подготовка файла окружения
Скопируйте шаблон `.env.example` в `.env`:
```bash
cp .env.example .env
```

### 3. Запуск в режиме разработки (с автоперезагрузкой)
```bash
npm run dev
```

### 4. Обычный запуск
```bash
npm start
```

---

## 🩺 Проверка работоспособности (Health Check)

После запуска сервер доступен по адресу `http://localhost:8080`.

### Запрос через cURL:
```bash
curl -i http://localhost:8080/api/v1/health
```

### Ожидаемый ответ (HTTP 200 OK):
```json
{
  "status": "pass",
  "app_name": "Strength Training Planner API",
  "version": "1.0.0",
  "environment": "development",
  "uptime": "15s",
  "timestamp": "2026-10-06T14:00:00.000Z",
  "checks": {
    "database": {
      "status": "up",
      "latencyMs": 2.1,
      "database": "strength_planner_db"
    }
  }
}
```

Также доступен алиас: `http://localhost:8080/health`.

---

## ЛР 7: Сервисный слой и CRUD

**Команда запуска:**
```bash
docker compose up --build -d
```

**Команда запуска тестов (модульные тесты без БД):**
```bash
npm test
```

**Новые эндпоинты:**

| Метод | Путь | Описание | Код успеха |
|-------|------|----------|-----------|
| `POST` | `/api/v1/exercises` | Создать упражнение | 201 + Location |
| `GET` | `/api/v1/exercises` | Список упражнений (?limit=&offset=) | 200 |
| `GET` | `/api/v1/exercises/:id` | Упражнение по ID | 200 |
| `PUT` | `/api/v1/exercises/:id` | Обновить упражнение | 200 |
| `DELETE` | `/api/v1/exercises/:id` | Удалить упражнение | 204 |
| `POST` | `/api/v1/programs` | Создать программу | 201 + Location |
| `GET` | `/api/v1/programs` | Список программ (?limit=&offset=) | 200 |
| `GET` | `/api/v1/programs/:id` | Программа по ID | 200 |
| `PUT` | `/api/v1/programs/:id` | Обновить программу | 200 |
| `DELETE` | `/api/v1/programs/:id` | Удалить программу | 204 |
| `POST` | `/api/v1/programs/:id/publish` | Опубликовать программу | 200 |

**Бизнес-правила ProgramService:**
- BR-P1: `duration_weeks` от 1 до 52 (иначе 400)
- BR-P2: `days_per_week` от 1 до 7 (иначе 400)
- BR-P3: Нельзя опубликовать уже опубликованную программу (409)
- BR-P4: Нельзя удалить опубликованную программу (409)
- BR-P5: Линейная прогрессия (`linear`) ограничена 16 неделями (иначе 400)

---

## ЛР 8: Валидация входных данных и централизованная обработка ошибок

Реализована декларативная валидация DTO и параметров запроса/пути с помощью **Zod**, трассировка запросов через заголовок `X-Request-ID` и единый централизованный обработчик ошибок.

### Формат ответа об ошибке
Все ошибки API возвращаются в едином формате и содержат заголовок `X-Request-ID`:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "request validation failed",
    "details": [
      { "field": "duration_weeks", "issue": "duration_weeks must be at most 52" }
    ],
    "requestId": "946e6624-40bc-4e56-abe0-5ddc60f16423",
    "timestamp": "2026-11-24T18:00:00.000Z"
  }
}
```

### Коды ошибок API
| Код | HTTP-статус | Когда возникает |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Нарушены правила валидации DTO, `query` (`limit`, `offset`) или `params` (`id`) |
| `MALFORMED_JSON` | 400 | Синтаксическая ошибка JSON, неверный тип значения или неизвестное поле |
| `INVALID_INPUT` | 400 | Нарушено бизнес-правило в сервисном слое |
| `NOT_FOUND` | 404 | Ресурс не найден или неизвестный путь |
| `CONFLICT` | 409 | Конфликт состояния или дубликат |
| `INTERNAL_ERROR` | 500 | Непредвиденная ошибка (клиенту возвращается только общее сообщение, детали — в журнал сервера с `requestId`) |

### Запуск тестов
```bash
# Модульные и HTTP-level тесты (не требуют БД):
npm test

# Интеграционные тесты репозиториев (требуют PostgreSQL):
npm run test:integration
```

---

## 🧪 Проверка компиляции TypeScript

Для проверки строгой статической типизации без запуска:
```bash
npx tsc --noEmit
```

---

## 🐳 Контейнеризация с Docker (Лабораторная работа №4)

Приложение упаковано в легковесный и безопасный Docker-контейнер с использованием **многоэтапной сборки (Multi-stage build)** на базе `node:20-alpine`.

### 1. Сборка Docker-образа
```bash
docker build -t my-backend-app:latest .
```

### 2. Запуск контейнера в фоновом режиме с пробросом порта и переменными окружения
```bash
docker run --name backend-container -d -p 8080:8080 -e HTTP_PORT=8080 my-backend-app:latest
```

### 3. Проверка статуса и логов
```bash
# Проверить запущенные контейнеры
docker ps

# Посмотреть логи работы сервиса
docker logs backend-container
```

### 4. Проверка эндпоинта /health внутри контейнера
```bash
curl -i http://localhost:8080/api/v1/health
```

### 5. Остановка и удаление контейнера
```bash
docker stop backend-container
docker rm backend-container
```
