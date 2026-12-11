const env = require('./src/config/env');
const createApp = require('./src/app');
const { closePool } = require('./src/config/db');

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`[Prince Points API] Listening on port ${env.port} (${env.nodeEnv})`);
  console.log(`[Prince Points API] Swagger UI: http://localhost:${env.port}/api-docs`);
});

async function shutdown(signal) {
  console.log(`[Prince Points API] Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
