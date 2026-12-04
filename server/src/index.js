import { createApp } from './app.js';
import { openDatabase } from './db/index.js';
import { llmConfigured } from './services/llm.js';
import { config } from './config.js';

const db = openDatabase();
const app = createApp(db);

const server = app.listen(config.port, () => {
  console.log(`Eva API listening on http://localhost:${config.port}`);
  console.log(`Database: ${config.databasePath}`);
  if (!llmConfigured()) console.warn('⚠  OPENAI_API_KEY is not set: chat replies will fail until you add it to .env');
  else console.log(`LLM: ${config.llm.baseUrl} · model ${config.llm.model}`);
});

const shutdown = () => server.close(() => { db.close(); process.exit(0); });
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
