import app from './app';
import { env } from './config/env';
import { prisma } from './prisma/client';

async function main() {
  await prisma.$connect();
  app.listen(env.PORT, () => {
    console.log(`Server running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
}

main().catch(async (err) => {
  console.error('Failed to start server:', err);
  await prisma.$disconnect();
  process.exit(1);
});
