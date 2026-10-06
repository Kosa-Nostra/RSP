import express from 'express';
import cors from 'cors';
import { loadConfig } from '../../internal/config/config.js';
import { HealthRepository } from '../../internal/repository/health.repository.js';
import { HealthService } from '../../internal/service/health.service.js';
import { HealthController } from '../../internal/controller/health.controller.js';

/**
 * Точка входа в серверное приложение (Composition Root / Bootstrap)
 * Отвечает за:
 * 1. Загрузку конфигурации из переменных окружения
 * 2. Инициализацию слоев (Repository -> Service -> Controller) и внедрение зависимостей (DI)
 * 3. Настройку маршрутизации (Routing) и middleware
 * 4. Запуск HTTP-сервера и обработку сигналов завершения (Graceful Shutdown)
 */
async function bootstrap(): Promise<void> {
  // 1. Загрузка конфигурации окружения
  const config = loadConfig();

  // 2. Инициализация слоев (Dependency Injection / Inversion of Control)
  // Data Access Layer (Repository)
  const healthRepository = new HealthRepository(config.db.name);

  // Business Logic Layer (Service)
  const healthService = new HealthService(healthRepository, config);

  // Transport Layer (Controller)
  const healthController = new HealthController(healthService);

  // 3. Создание и настройка Express сервера
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());

  // Простой логгер входящих запросов
  app.use((req, _res, next) => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${req.method} ${req.url}`);
    next();
  });

  // 4. Регистрация эндпоинтов
  // Главный эндпоинт проверки здоровья согласно ТЗ ЛР3
  app.get('/api/v1/health', healthController.getHealth);
  // Алиас для удобства микросервисных оркестраторов (Kubernetes / Docker)
  app.get('/health', healthController.getHealth);

  // Корневой маршрут с базовой информацией о сервисе
  app.get('/', (_req, res) => {
    res.json({
      message: `Welcome to ${config.appName}`,
      version: config.version,
      environment: config.appEnv,
      docs: '/api/v1/docs',
      health: '/api/v1/health',
    });
  });

  // 5. Запуск прослушивания порта
  const server = app.listen(config.port, () => {
    console.log('========================================================');
    console.log(`🚀 Сервис "${config.appName}" успешно запущен!`);
    console.log(`🌍 Окружение:       ${config.appEnv}`);
    console.log(`📡 Порт:            ${config.port}`);
    console.log(`🩺 Health-check:    http://localhost:${config.port}/api/v1/health`);
    console.log('========================================================');
  });

  // Graceful Shutdown (корректное завершение работы)
  const shutdown = (signal: string) => {
    console.log(`\nПолучен сигнал ${signal}. Завершение работы сервера...`);
    server.close(() => {
      console.log('HTTP-сервер остановлен. Ресурсы освобождены.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

// Запуск приложения
bootstrap().catch((err) => {
  console.error('Критическая ошибка при запуске приложения:', err);
  process.exit(1);
});
