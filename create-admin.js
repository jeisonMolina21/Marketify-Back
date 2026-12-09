const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({ datasourceUrl: 'file:./dev.db' });

async function main() {
  try {
    const now = new Date();
    const user = await prisma.$executeRaw`INSERT INTO [User] (id, role, name, email, phone, passwordHash, status, storeId, createdAt, updatedAt) VALUES ('user-super-001', 'SUPER_ADMIN', 'Super User', 'jm6120346@gmail.com', NULL, '$2b$14$eITmk6dIJGK3VmY8oljQxuFF.KdqGwPH/GE.3Q3j7.EIFR0S.q8pq', 'ACTIVE', NULL, ${now}, ${now})`;
    console.log('Super admin user created successfully');
    console.log('Rows affected:', user);
  } catch (error) {
    console.error('Error creating user:', error);
  } finally {
    await prisma.$disconnect();
  }
}

main();