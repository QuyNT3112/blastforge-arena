import dotenv from 'dotenv';
dotenv.config();

export const env = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://blastforge:blastforge_secret_change_me@localhost:5432/blastforge_db',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  aiServiceUrl: process.env.AI_SERVICE_URL ?? 'http://localhost:8000',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev_access_secret_change_in_prod',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev_refresh_secret_change_in_prod',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  accessTokenTtl: '15m',
  refreshTokenTtlDays: 14,
};
