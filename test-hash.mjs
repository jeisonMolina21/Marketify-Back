import { randomBytes, scryptSync } from 'node:crypto'
const KEY_LENGTH = 64
const salt = randomBytes(16).toString('hex')
const derived = scryptSync('Marketify@2026', salt, KEY_LENGTH).toString('hex')
console.log(`salt: ${salt}`)
console.log(`hash: ${derived}`)
console.log(`full: ${salt}:${derived}`)