 param([string]$Email, [string]$Role)
 
 $sql = "INSERT INTO [User] (id, role, name, email, phone, passwordHash, status) VALUES ('user-super-001', '$Role', 'Super User', '$Email', NULL, '\$2b\$14\$eITmk6dIJGK3VmY8oljQxuFF.KdqGwPH/GE.3Q3j7.EIFR0S.q8pq', 'ACTIVE');"
 
 Write-Host "Executing: $sql"
 
 # Execute via prisma
 & cmd /c "cd D:\proyectos\Proyectos web\Marketify\Back && npx prisma db execute --raw $sql"