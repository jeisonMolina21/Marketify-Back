#!/usr/bin/env pwsh
$connection = "sqlite:./dev.db"
Write-Host "Creating superadmin user..."
Write-Host "Email: jm6120346@gmail.com"

# Hash the password using the app's hash function would require running TSX
# Instead, let's use prisma with a placeholder and we'll update it

# Actually, let's use the prisma migrate or seed approach
# First, let's check if there's a seed script

$packageJson = Get-Content "package.json" -Raw | ConvertFrom-Json
Write-Host "Available scripts: " $packageJson.scripts