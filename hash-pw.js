const { hashPassword } = require('./src/lib/password');
const pw = process.argv[2] || 'Horizonte2003';
console.log('Password:', pw);
console.log('Hash:', hashPassword(pw));