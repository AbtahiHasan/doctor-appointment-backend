import app from './app';
import { config } from './config';
import { paymentsService } from './modules/payments/payments.service';
import { prisma } from './prisma/client';

const EXPIRY_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

async function sweepExpiredBookings() {
  try {
    const cancelled = await paymentsService.expireStale();
    if (cancelled > 0) {
      console.log(`Released ${cancelled} expired unpaid booking(s)`);
    }
  } catch (error) {
    console.error('Failed to sweep expired bookings:', error);
  }
}

async function main() {
  await prisma.$connect();
  app.listen(config.app.port, () => {
    console.log(
      `Server running on http://localhost:${config.app.port} (${config.app.env})`,
    );
    console.log(
      `Payment gateway configured: ${config.sslcommerz.isConfigured} (sandbox: ${config.sslcommerz.isSandbox})`,
    );
  });

  await sweepExpiredBookings();
  setInterval(sweepExpiredBookings, EXPIRY_SWEEP_INTERVAL_MS).unref();
}

main().catch(async (err) => {
  console.error('Failed to start server:', err);
  await prisma.$disconnect();
  process.exit(1);
});
