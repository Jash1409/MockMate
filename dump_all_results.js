const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'signups.db');
const db = new sqlite3.Database(dbPath);

console.log('=== ALL DATABASE RESULTS ===\n');

// Show users
db.all('SELECT id, name, email, created_at FROM signups ORDER BY id', (err, users) => {
  if (err) {
    console.error('Error reading users:', err.message);
    return;
  }
  
  console.log('👥 USERS:');
  if (users.length === 0) {
    console.log('No users found.');
  } else {
    console.table(users);
  }
  console.log('\n');

  // Show aptitude results
  db.all('SELECT * FROM aptitude_results ORDER BY taken_at DESC', (err, aptResults) => {
    if (err) {
      console.error('Error reading aptitude results:', err.message);
      return;
    }
    
    console.log('📊 APTITUDE TEST RESULTS:');
    if (aptResults.length === 0) {
      console.log('No aptitude results found.');
    } else {
      console.table(aptResults);
    }
    console.log('\n');

    // Show coding results
    db.all('SELECT * FROM coding_results ORDER BY taken_at DESC', (err, codeResults) => {
      if (err) {
        console.error('Error reading coding results:', err.message);
        return;
      }
      
      console.log('💻 CODING CHALLENGE RESULTS:');
      if (codeResults.length === 0) {
        console.log('No coding results found.');
      } else {
        console.table(codeResults);
      }
      
      db.close();
    });
  });
});








