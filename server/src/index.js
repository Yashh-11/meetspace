import 'dotenv/config';
import http from 'node:http';
import mongoose from 'mongoose';
import pino from 'pino';
import { app } from './app.js';
import { env, assertEnv } from './config/env.js';
import { createSocketServer } from './sockets/index.js';

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });

assertEnv();

await mongoose.connect(env.mongoUri);
logger.info({ db: 'connected' }, 'MongoDB connected');

const server = http.createServer(app);
createSocketServer(server, { origin: env.clientOrigin, logger });

server.listen(env.port, () => {
  logger.info({ port: env.port, env: env.nodeEnv }, 'MeetSpace API listening');
});

function shutdown(signal) {
  logger.info({ signal }, 'Shutting down');
  server.close(() => {
    mongoose.connection.close(false).then(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
