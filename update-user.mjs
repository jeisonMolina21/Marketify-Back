const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({ datasourceUrl: 'file:./dev.db' });

async function main() {
  const hash = '55744893df6e779ff89343ecb1532d93:461bdb0215192bc1b9d3af204088b89964f31cbba3562c45419a93513a21336dfb237daba23e74b15d1b5f0061b2b054640939ad175ee8022fc2f740323977c7';
  const result = await prisma.\$executeRaw\`UPDATE [User] SET passwordHash = \${hash} WHERE email = 'jm6120346@gmail.com'\`;
  console.log('Rows updated:', result);
}

main()
  .then(() => prisma.\$disconnect())
  .catch((e) => { console.error(e); prisma.\$disconnect(); process.exit(1); });