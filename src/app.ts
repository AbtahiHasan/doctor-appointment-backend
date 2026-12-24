import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import morgan from 'morgan';
import { config } from './config';
import adminRouter from './modules/admin/admin.routes';
import authRouter from './modules/auth/auth.routes';
import appointmentsRouter from './modules/appointments/appointments.routes';
import doctorsRouter from './modules/doctors/doctors.routes';
import notificationsRouter from './modules/notifications/notifications.routes';
import patientsRouter from './modules/patients/patients.routes';
import paymentsRouter from './modules/payments/payments.routes';
import publicRouter from './modules/public/public.routes';
import specializationsRouter from './modules/specializations/specializations.routes';
import usersRouter from './modules/users/users.routes';
import { errorHandler, notFound } from './shared/errorHandler';

const app = express();

app.use(cors({ origin: config.app.frontendUrl, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(morgan(config.app.isDevelopment ? 'dev' : 'combined'));

app.get('/health', (_req, res) => {
  res.json({ success: true, message: 'OK', data: { status: 'healthy' } });
});

// ---- Modules (register each feature here) ----
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/users', usersRouter);
app.use('/api/public', publicRouter);
app.use('/api/specializations', specializationsRouter);
app.use('/api/doctors', doctorsRouter);
app.use('/api/appointments', appointmentsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/patients', patientsRouter);
app.use('/api/payments', paymentsRouter);

app.use(notFound);
app.use(errorHandler);

export default app;
