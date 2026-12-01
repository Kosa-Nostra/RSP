import dotenv from 'dotenv';

// Загрузка переменных окружения из файла .env
dotenv.config();

export interface DatabaseConfig {
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
  maxConns: number;
  /** Строка подключения вида postgresql://user:pass@host:port/db */
  connectionString: string;
}

export interface AppConfig {
  appName: string;
  appEnv: string;
  port: number;
  version: string;
  db: DatabaseConfig;
  jwtSecret: string;
  jwtTtlSeconds: number;
}

/**
 * Загрузка и валидация конфигурации приложения из переменных окружения.
 * Соответствует требованиям ЛР5 и ЛР9 (А1): секретный ключ JWT считывается
 * только из переменных окружения и не хранится в исходном коде.
 */
export function loadConfig(): AppConfig {
  const port = parseInt(process.env.HTTP_PORT || process.env.PORT || '8080', 10);
  const dbPort = parseInt(process.env.DB_PORT || '5432', 10);
  const dbMaxConns = parseInt(process.env.DB_MAX_CONNS || '10', 10);
  const jwtTtlSeconds = parseInt(process.env.JWT_TTL || '3600', 10);

  const jwtSecret = process.env.JWT_SECRET?.trim() ?? '';
  if (!jwtSecret) {
    throw new Error('JWT_SECRET environment variable is required');
  }

  const dbUser = process.env.DB_USER || 'app_user';
  const dbPassword = process.env.DB_PASSWORD || '';
  const dbHost = process.env.DB_HOST || 'localhost';
  const dbName = process.env.DB_NAME || 'strength_planner_db';

  const encodedPassword = encodeURIComponent(dbPassword);
  const connectionString = `postgresql://${dbUser}:${encodedPassword}@${dbHost}:${dbPort}/${dbName}?sslmode=disable`;

  return {
    appName: process.env.APP_NAME || 'Strength Training Planner API',
    appEnv: process.env.APP_ENV || 'development',
    port: isNaN(port) ? 8080 : port,
    version: process.env.APP_VERSION || '1.0.0',
    db: {
      host: dbHost,
      port: isNaN(dbPort) ? 5432 : dbPort,
      name: dbName,
      user: dbUser,
      password: dbPassword,
      maxConns: isNaN(dbMaxConns) ? 10 : dbMaxConns,
      connectionString,
    },
    jwtSecret,
    jwtTtlSeconds: isNaN(jwtTtlSeconds) || jwtTtlSeconds <= 0 ? 3600 : jwtTtlSeconds,
  };
}
