import { PrismaClient } from '@prisma/client';
import { config } from '../config';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: config.app.isDevelopment ? ['warn', 'error'] : ['error'],
  });

if (config.app.isDevelopment) {
  globalForPrisma.prisma = prisma;
}
