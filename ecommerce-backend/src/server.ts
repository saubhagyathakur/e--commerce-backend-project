import { createApp } from './app.js';
import { config } from './config/env.js';
import { logger } from './utils/logger.js';

const { app, close } = createApp({ config });

const server = app.listen(config.PORT, () => {
  logger.info('server_started', {
    port: config.PORT,
    env: config.NODE_ENV,
    databasePath: config.DATABASE_PATH,
  });
});

let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('server_shutting_down', { signal });

  server.close((err) => {
    if (err) {
      logger.error('server_close_error', { error: err.message });
      process.exitCode = 1;
    }
    try {
      close();
    } catch (dbErr) {
      logger.error('database_close_error', {
        error: dbErr instanceof Error ? dbErr.message : String(dbErr),
      });
    }
    logger.info('server_stopped');
    process.exit();
  });

  setTimeout(() => {
    logger.error('forced_shutdown_timeout');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
