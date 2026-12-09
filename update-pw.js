const { PrismaClient } = require('@prisma/client');
const { hashPassword } = require('./src/lib/password');

const prisma = new PrismaClient({ datasourceUrl: 'file:./dev.db' });
const passwordHash = hashPassword('Horizonte2003');

async function main() {
  // Update the existing superadmin's password hash
  const result = await prisma.$executeRaw`UPDATE [User] SET passwordHash = ${passwordHash} WHERE email = 'jm6120346@gmail.com'`;
  console.log('Rows updated:');
  
  // Verify the user
  const users = await prisma.$queryRaw`SELECT id, email, role, status FROM [User]`;
  console.log('Users in database:', JSON.stringify(users, null, 2));
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error('Error:', e);
    process.exit(1);
  });