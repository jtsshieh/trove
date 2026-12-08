import { createPrismaClient } from "@/lib/sqlite";

const prisma = globalThis.prismaGlobal ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalThis.prismaGlobal = prisma;

declare const globalThis: {
	prismaGlobal: ReturnType<typeof createPrismaClient>;
} & typeof global;

export { prisma };
