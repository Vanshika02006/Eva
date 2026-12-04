import path from 'node:path';

const env = process.env;

export const config = {
  env: env.NODE_ENV || 'development',
  isProd: env.NODE_ENV === 'production',
  port: Number(env.PORT) || 3001,
  databasePath: env.DATABASE_PATH || path.resolve(process.cwd(), '../data/eva.db'),
  cookieSecure: env.COOKIE_SECURE === 'true',
  sessionDays: 30,
  llm: {
    apiKey: env.OPENAI_API_KEY || '',
    baseUrl: (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: env.OPENAI_MODEL || 'gpt-4o-mini',
    utilityModel: env.OPENAI_UTILITY_MODEL || env.OPENAI_MODEL || 'gpt-4o-mini',
    embeddingModel: env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small',
    timeoutMs: Number(env.LLM_TIMEOUT_MS) || 60000,
  },
};
