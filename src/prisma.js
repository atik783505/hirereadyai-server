const { PrismaClient } = require('@prisma/client');

// Atlas URIs pasted without a database name (…mongodb.net/?…) fail with
// "empty database name not allowed". Default to the hirereadyai database.
function databaseUrl() {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (!url.pathname || url.pathname === '/') url.pathname = '/hirereadyai';
    return url.toString();
  } catch {
    return raw;
  }
}

const url = databaseUrl();
const prisma = global.__hirereadyPrisma || new PrismaClient(
  url ? { datasources: { db: { url } } } : undefined,
);
if (process.env.NODE_ENV !== 'production') global.__hirereadyPrisma = prisma;
module.exports = prisma;
