const { PrismaClient } = require('@prisma/client');
const { hashPassword } = require('./src/lib/password');

const prisma = new PrismaClient({ datasourceUrl: 'file:./dev.db' });

async function main() {
  const password = 'Horizonte2003';
  const passwordHash = hashPassword(password);
  console.log('Generated hash:', passwordHash);
  
  const user = await prisma.$executeRaw`INSERT INTO [User] (id, role, name, email, phone, passwordHash, status, createdAt, updatedAt) VALUES ('user-valid-001', 'SUPER_ADMIN', 'Valid User', 'jm6120346@gmail.com', NULL, ${passwordHash}, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`;
  console.log('User created, rows affected:', user);
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error('Error:', e);
    process.exit(1);
  });