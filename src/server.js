import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import voiceRoutes from './routes/voiceRoutes.js';
import { initializeFirebase } from './config/firebase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize Firebase Admin (if credentials available)
try {
  initializeFirebase();
} catch (e) {
  console.warn('Firebase init skipped:', e.message);
}

// Global Middlewares
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));

// Larger body limit only for base64 audio upload endpoints; tighter limit elsewhere
const audioJsonParser = express.json({ limit: '25mb' });
const defaultJsonParser = express.json({ limit: '2mb' });
const AUDIO_JSON_PATHS = new Set([
  '/api/voice/process-audio',
  '/api/voice/agent/process-audio',
  '/api/process-audio',
  '/api/agent/process-audio'
]);
app.use((req, res, next) => {
  const parser = AUDIO_JSON_PATHS.has(req.path) ? audioJsonParser : defaultJsonParser;
  return parser(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Serve Public Static Files safely
try {
  app.use(express.static(path.join(__dirname, '../public')));
} catch (e) {
  // Ignored in serverless environment
}

// Mount API Routes
app.use('/api/voice', voiceRoutes);
app.use('/api', voiceRoutes); // Backup mount for convenience

// Root Health / Info endpoint fallback
app.get('/api-info', (req, res) => {
  res.json({
    service: 'LigthsON Voice-Enabled Transaction Agent API',
    status: 'online',
    version: '1.0.0',
    endpoints: {
      health: 'GET /api/voice/health',
      categories: 'GET /api/voice/categories',
      processAudio: 'POST /api/voice/process-audio',
      processText: 'POST /api/voice/process-text',
      parse: 'POST /api/voice/parse',
      confirmCommit: 'POST /api/voice/confirm-commit',
      query: 'POST /api/voice/query'
    }
  });
});

// Root route handler fallback for serverless
app.get('/health', (req, res) => {
  res.json({ status: 'online', timestamp: new Date().toISOString() });
});

// JSON 404 handler for unknown API routes
app.use(['/api/voice', '/api'], (req, res) => {
  return res.status(404).json({
    success: false,
    error: 'Not Found',
    message: `Route ${req.method} ${req.originalUrl} does not exist.`
  });
});

// Global Express Error Handler for Serverless Safety
app.use((err, req, res, next) => {
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid JSON payload',
      message: err.message
    });
  }
  if (err?.type === 'entity.too.large' || err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false,
      error: 'Payload Too Large',
      message: err.message || 'Uploaded payload exceeds the allowed size limit.'
    });
  }
  const statusCode = Number(err?.statusCode || err?.status) || 500;
  if (statusCode >= 500) {
    console.error('❌ Serverless Uncaught Error:', err);
  }
  return res.status(statusCode).json({
    success: false,
    error: statusCode >= 500 ? 'Internal Server Error' : (err.name || 'Request Error'),
    message: err.message || 'An unexpected error occurred during function invocation'
  });
});

// Only start standalone HTTP server if NOT running on Vercel
if (!process.env.VERCEL) {
  const server = app.listen(PORT, () => {
    console.log(`
========================================================================
🚀 Voice-Enabled Transaction Agent API Server is RUNNING!
📡 Listening on: http://localhost:${PORT}
🌐 Interactive Sandbox: http://localhost:${PORT}
📄 Health Check Endpoint: http://localhost:${PORT}/api/voice/health
========================================================================
    `);
  });

  const gracefulShutdown = (signal) => {
    console.log(`\n🛑 Received ${signal}. Closing HTTP server gracefully...`);
    server.close(() => {
      console.log('✅ HTTP server closed cleanly.');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    console.error('❌ Unhandled Promise Rejection:', reason);
  });
}

export default app;
