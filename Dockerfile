# ========================================================
# Этап 1: Сборка TypeScript приложения (Builder Stage)
# ========================================================
FROM node:20-alpine AS builder

WORKDIR /app

# Копируем манифесты зависимостей для эффективного кэширования слоев
COPY package*.json ./

# Устанавливаем ВСЕ зависимости (включая devDependencies для компилятора TypeScript)
RUN npm ci

# Копируем конфигурацию TypeScript и исходный код проекта
COPY tsconfig.json ./
COPY cmd ./cmd
COPY internal ./internal

# Компилируем исходный код TypeScript в JavaScript (каталог dist/)
RUN npm run build

# ========================================================
# Этап 2: Финальный легковесный образ (Production Runner)
# ========================================================
FROM node:20-alpine AS runner

WORKDIR /app

# Устанавливаем режим работы production
ENV NODE_ENV=production

# Копируем манифесты зависимостей для установки только продакшн-пакетов
COPY package*.json ./

# Устанавливаем ТОЛЬКО production-зависимости (без typescript, tsx, @types/*) и чистим кэш
RUN npm ci --omit=dev && npm cache clean --force

# Копируем скомпилированные JS-файлы из этапа сборки
COPY --from=builder /app/dist ./dist

# Безопасность: переключаемся на встроенного непривилегированного пользователя node
USER node

# Документируем порт, который слушает приложение
EXPOSE 8080

# Команда запуска скомпилированного сервиса
CMD ["node", "dist/cmd/app/index.js"]
