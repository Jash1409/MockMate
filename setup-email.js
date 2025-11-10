// Simple script to help set up email credentials
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('🔧 Email Setup for Forgot Password Feature');
console.log('==========================================');
console.log('');
console.log('To enable the forgot password feature, you need to:');
console.log('1. Enable 2-Factor Authentication on your Gmail account');
console.log('2. Generate an App Password for this application');
console.log('3. Use that App Password (not your regular Gmail password)');
console.log('');

rl.question('Enter your Gmail address: ', (email) => {
  rl.question('Enter your Gmail App Password (16 characters): ', (password) => {
    console.log('');
    console.log('📧 Email Configuration:');
    console.log(`EMAIL_USER=${email}`);
    console.log(`EMAIL_PASS=${password}`);
    console.log('');
    console.log('To use these credentials, run:');
    console.log(`set EMAIL_USER=${email}`);
    console.log(`set EMAIL_PASS=${password}`);
    console.log('');
    console.log('Then restart your server with: node server.js');
    rl.close();
  });
});







