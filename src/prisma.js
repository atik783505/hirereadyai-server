const { PrismaClient } = require('@prisma/client');
const prisma = global.__hirereadyPrisma || new PrismaClient();
if (process.env.NODE_ENV !== 'production') global.__hirereadyPrisma = prisma;
module.exports = prisma;
