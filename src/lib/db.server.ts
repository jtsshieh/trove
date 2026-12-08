import { createPrismaClient } from "@/lib/sqlite";

const globalForPrisma = globalThis as typeof globalThis & {
	prismaGlobal?: ReturnType<typeof createPrismaClient>;
};

const prisma = globalForPrisma.prismaGlobal ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prismaGlobal = prisma;

export { prisma };
