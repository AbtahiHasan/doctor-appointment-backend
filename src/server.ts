import app from './app';
import { config } from './config';
import { prisma } from './prisma/client';

async function main() {
  await prisma.$connect();
  app.listen(config.app.port, () => {
    console.log(
      `Server running on http://localhost:${config.app.port} (${config.app.env})`,
    );
  });
}

main().catch(async (err) => {
  console.error('Failed to start server:', err);
  await prisma.$disconnect();
  process.exit(1);
});
