import cors from 'cors';
import express from 'express';
import morgan from 'morgan';
import { env } from './config/env';
import usersRouter from './modules/users/users.routes';
import { errorHandler, notFound } from './shared/errorHandler';

const app = express();

app.use(cors());
app.use(express.json());
app.use(morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined'));

app.get('/health', (_req, res) => {
  res.json({ success: true, message: 'OK', data: { status: 'healthy' } });
});

// ---- Modules (register each feature here) ----
app.use('/api/users', usersRouter);

app.use(notFound);
app.use(errorHandler);

export default app;
