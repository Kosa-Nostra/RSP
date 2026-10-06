import dotenv from 'dotenv';
import path from 'path';

// Загрузка переменных окружения из файла .env
dotenv.config();

export interface DatabaseConfig {
  host: string;
  port: number;
  name: string;
  user: string;
}

export interface AppConfig {
  appName: string;
  appEnv: string;
  port: number;
  version: string;
  db: DatabaseConfig;
  jwtSecret: string;
}

/**
 * Загрузка и валидация конфигурации приложения из переменных окружения
 */
export function loadConfig(): AppConfig {
  const port = parseInt(process.env.HTTP_PORT || process.env.PORT || '8080', 10);
  const dbPort = parseInt(process.env.DB_PORT || '5432', 10);

  return {
    appName: process.env.APP_NAME || 'Strength Training Planner API',
    appEnv: process.env.APP_ENV || 'development',
    port: isNaN(port) ? 8080 : port,
    version: process.env.APP_VERSION || '1.0.0',
    db: {
      host: process.env.DB_HOST || 'localhost',
      port: isNaN(dbPort) ? 5432 : dbPort,
      name: process.env.DB_NAME || 'strength_planner_db',
      user: process.env.DB_USER || 'postgres',
    },
    jwtSecret: process.env.JWT_SECRET || 'dev_secret_key',
  };
}
