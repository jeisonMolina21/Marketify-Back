import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient({
  datasourceUrl: 'file:./dev.db'
})

async function main() {
  const user = await prisma.$executeRaw`
    INSERT INTO [User] (id, role, name, email, phone, passwordHash, status) 
    VALUES ('user-super-001', 'SUPER_ADMIN', 'Super User', 'jm6120346@gmail.com', NULL, '$2b$14$eITmk6dIJGK3VmY8oljQxuFF.KdqGwPH/GE.3Q3j7.EIFR0S.q8pq', 'ACTIVE')
  `
  console.log('Super admin user created:', user)
}

main()
  .then(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })