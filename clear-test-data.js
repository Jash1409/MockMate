const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'signups.db');
const db = new sqlite3.Database(dbPath);

console.log('🗑️  CLEARING TEST DATA (Keeping Users)');
console.log('=====================================\n');

// First, let's see what we're about to delete
db.all("SELECT name FROM sqlite_master WHERE type='table'", (err, tables) => {
  if (err) {
    console.error('Error reading tables:', err.message);
    return;
  }
  
  console.log('📋 TABLES FOUND:');
  tables.forEach((table, index) => {
    console.log(`${index + 1}. ${table.name}`);
  });
  console.log('\n');

  // Show current data counts before deletion
  console.log('📊 DATA COUNTS BEFORE DELETION:');
  console.log('─'.repeat(40));
  
  let completed = 0;
  const totalTables = tables.length;
  
  tables.forEach(table => {
    if (table.name === 'signups' || table.name === 'sqlite_sequence') {
      completed++;
      if (completed === totalTables) {
        performDeletion();
      }
      return;
    }
    
    db.all(`SELECT COUNT(*) as count FROM ${table.name}`, (err, result) => {
      if (err) {
        console.log(`${table.name}: Error reading count`);
      } else {
        console.log(`${table.name}: ${result[0].count} rows`);
      }
      
      completed++;
      if (completed === totalTables) {
        performDeletion();
      }
    });
  });
});

function performDeletion() {
  console.log('\n🗑️  DELETING TEST DATA...');
  console.log('─'.repeat(40));
  
  // Delete from all tables except signups and sqlite_sequence
  const tablesToClear = [
    'aptitude_test_results',
    'aptitude_results', 
    'coding_results',
    'user_test_progress'
  ];
  
  let deleted = 0;
  const totalToDelete = tablesToClear.length;
  
  tablesToClear.forEach(tableName => {
    db.run(`DELETE FROM ${tableName}`, (err) => {
      if (err) {
        console.log(`❌ ${tableName}: Error - ${err.message}`);
      } else {
        console.log(`✅ ${tableName}: Cleared successfully`);
      }
      
      deleted++;
      if (deleted === totalToDelete) {
        showFinalResults();
      }
    });
  });
}

function showFinalResults() {
  console.log('\n📊 DATA COUNTS AFTER DELETION:');
  console.log('─'.repeat(40));
  
  // Show final counts
  db.all("SELECT name FROM sqlite_master WHERE type='table'", (err, tables) => {
    if (err) {
      console.error('Error reading tables:', err.message);
      return;
    }
    
    let completed = 0;
    const totalTables = tables.length;
    
    tables.forEach(table => {
      if (table.name === 'signups' || table.name === 'sqlite_sequence') {
        completed++;
        if (completed === totalTables) {
          console.log('\n✅ CLEANUP COMPLETE!');
          console.log('─'.repeat(40));
          console.log('✅ User accounts preserved');
          console.log('✅ All test data cleared');
          console.log('✅ Database ready for fresh start');
          console.log('─'.repeat(40));
          db.close();
        }
        return;
      }
      
      db.all(`SELECT COUNT(*) as count FROM ${table.name}`, (err, result) => {
        if (err) {
          console.log(`${table.name}: Error reading count`);
        } else {
          console.log(`${table.name}: ${result[0].count} rows`);
        }
        
        completed++;
        if (completed === totalTables) {
          console.log('\n✅ CLEANUP COMPLETE!');
          console.log('─'.repeat(40));
          console.log('✅ User accounts preserved');
          console.log('✅ All test data cleared');
          console.log('✅ Database ready for fresh start');
          console.log('─'.repeat(40));
          db.close();
        }
      });
    });
  });
}




