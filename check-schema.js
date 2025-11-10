const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'signups.db');
const db = new sqlite3.Database(dbPath);

console.log('🔍 CHECKING TABLE SCHEMAS:\n');

// Check aptitude_test_results schema
db.all("PRAGMA table_info(aptitude_test_results)", (err, columns) => {
  if (err) {
    console.error('Error reading schema:', err.message);
    return;
  }
  
  console.log('📊 APTITUDE_TEST_RESULTS COLUMNS:');
  console.table(columns);
  
  db.close();
});




