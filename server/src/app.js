import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { authenticate, requireAuth } from './middleware/auth.js';
import { errorHandler, requireJson } from './middleware/errors.js';
import authRoutes from './routes/auth.js';
import chatRoutes, { messageRoutes } from './routes/chats.js';
import memoryRoutes from './routes/memories.js';
import settingsRoutes from './routes/settings.js';
import insightRoutes from './routes/insights.js';
import growthRoutes from './routes/growth.js';
import { MODES } from './services/modes.js';
import { llmConfigured } from './services/llm.js';
import { config } from './config.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        connectSrc: ["'self'"],
        mediaSrc: ["'self'", 'blob:'],
      },
    },
  }));
  app.use(express.json({ limit: '300kb' }));
  app.use(cookieParser());
  app.use('/api', requireJson, authenticate(db));

  app.get('/api/health', (_req, res) => res.json({ ok: true, llmConfigured: llmConfigured(), model: config.llm.model }));
  app.get('/api/modes', (_req, res) => res.json({ modes: Object.entries(MODES).map(([id, m]) => ({ id, label: m.label })) }));
  app.use('/api/auth', authRoutes(db));
  app.use('/api/chats', requireAuth, chatRoutes(db));
  app.use('/api/messages', requireAuth, messageRoutes(db));
  app.use('/api/memories', requireAuth, memoryRoutes(db));
  app.use('/api/settings', requireAuth, settingsRoutes(db));
  app.use('/api/insights', requireAuth, insightRoutes(db));
  app.use('/api/growth', requireAuth, growthRoutes(db));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.', code: 'not_found' }));

  // Serve the built frontend in production.
  const dist = path.resolve(here, '../../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
