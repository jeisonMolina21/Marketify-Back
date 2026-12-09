const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({ datasourceUrl: 'file:./dev.db' });

async function main() {
  const users = await prisma.$queryRaw`SELECT id, email, role, status FROM [User]`;
  console.log('Users in database:', JSON.stringify(users, null, 2));
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });