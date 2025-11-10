const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'signups.db');
const db = new sqlite3.Database(dbPath);

console.log('=== COMPLETE DATABASE OVERVIEW ===\n');

// Global variables to store data for summary
let users = [];
let detailedAptResults = [];
let legacyAptResults = [];
let codeResults = [];

// Show users
db.all('SELECT id, name, email, created_at, CASE WHEN google_id IS NOT NULL THEN "Google" ELSE "Email" END as signup_method FROM signups ORDER BY id', (err, userData) => {
  if (err) {
    console.error('Error reading users:', err.message);
    return;
  }
  
  users = userData;
  console.log('👥 REGISTERED USERS:');
  if (users.length === 0) {
    console.log('No users found.');
  } else {
    console.table(users);
  }
  console.log('\n');

  // Show detailed aptitude test results (new system)
  db.all('SELECT user_id, difficulty, score, total_questions, time_taken_seconds, taken_at FROM aptitude_test_results ORDER BY taken_at DESC', (err, detailedData) => {
    if (err) {
      console.error('Error reading detailed aptitude results:', err.message);
      return;
    }
    
    detailedAptResults = detailedData;
    console.log('📊 DETAILED APTITUDE TEST RESULTS (New System):');
    if (detailedAptResults.length === 0) {
      console.log('No detailed aptitude results found.');
    } else {
      // Format the data for better readability
      const formattedResults = detailedAptResults.map(result => ({
        'User ID': result.user_id,
        'Difficulty': result.difficulty,
        'Score': `${result.score}/${result.total_questions}`,
        'Percentage': `${Math.round((result.score / result.total_questions) * 100)}%`,
        'Time (min)': Math.round(result.time_taken_seconds / 60 * 10) / 10,
        'Date': result.taken_at ? new Date(result.taken_at).toLocaleDateString() : 'Unknown'
      }));
      console.table(formattedResults);
    }
    console.log('\n');

    // Show legacy aptitude results
    db.all('SELECT user_id, score, total, category, taken_at FROM aptitude_results ORDER BY taken_at DESC', (err, legacyData) => {
      if (err) {
        console.error('Error reading legacy aptitude results:', err.message);
        return;
      }
      
      legacyAptResults = legacyData;
      console.log('📈 LEGACY APTITUDE TEST RESULTS:');
      if (legacyAptResults.length === 0) {
        console.log('No legacy aptitude results found.');
      } else {
        const formattedLegacy = legacyAptResults.map(result => ({
          'User ID': result.user_id,
          'Category': result.category,
          'Score': `${result.score}/${result.total}`,
          'Percentage': `${Math.round((result.score / result.total) * 100)}%`,
          'Date': new Date(result.taken_at).toLocaleDateString()
        }));
        console.table(formattedLegacy);
      }
      console.log('\n');

      // Show coding results
      db.all('SELECT user_id, problem, passed_tests, total_tests, language, duration_seconds, taken_at FROM coding_results ORDER BY taken_at DESC', (err, codingData) => {
        if (err) {
          console.error('Error reading coding results:', err.message);
          return;
        }
        
        codeResults = codingData;
        console.log('💻 CODING CHALLENGE RESULTS:');
        if (codeResults.length === 0) {
          console.log('No coding results found.');
        } else {
          const formattedCoding = codeResults.map(result => ({
            'User ID': result.user_id,
            'Problem': result.problem,
            'Tests Passed': `${result.passed_tests || 0}/${result.total_tests}`,
            'Language': result.language,
            'Duration (min)': Math.round(result.duration_seconds / 60 * 10) / 10,
            'Date': new Date(result.taken_at).toLocaleDateString()
          }));
          console.table(formattedCoding);
        }
        console.log('\n');

        // Show user test progress (if table exists)
        db.all("SELECT name FROM sqlite_master WHERE type='table' AND name='user_test_progress'", (err, tableCheck) => {
          if (err) {
            console.error('Error checking tables:', err.message);
            return;
          }
          
          if (tableCheck.length === 0) {
            console.log('🔓 USER TEST PROGRESS:');
            console.log('Progress tracking table not yet created.');
            console.log('\n');
            
            // Show summary statistics
            showSummaryStats();
          } else {
            db.all('SELECT user_id, difficulty, test_number, unlocked, completed, best_score, last_attempted FROM user_test_progress ORDER BY user_id, difficulty, test_number', (err, progressResults) => {
              if (err) {
                console.error('Error reading user progress:', err.message);
                return;
              }
              
              console.log('🔓 USER TEST PROGRESS (Unlock System):');
              if (progressResults.length === 0) {
                console.log('No progress data found.');
              } else {
                const formattedProgress = progressResults.map(progress => ({
                  'User ID': progress.user_id,
                  'Difficulty': progress.difficulty,
                  'Test #': progress.test_number,
                  'Unlocked': progress.unlocked ? '✅' : '❌',
                  'Completed': progress.completed ? '✅' : '❌',
                  'Best Score': progress.best_score,
                  'Last Attempt': progress.last_attempted ? new Date(progress.last_attempted).toLocaleDateString() : 'Never'
                }));
                console.table(formattedProgress);
              }
              console.log('\n');
              
              // Show summary statistics
              showSummaryStats();
            });
          }
        });
      });
    });
  });
});

function showSummaryStats() {
  console.log('📈 SUMMARY STATISTICS:');
  console.log('─'.repeat(50));
  console.log(`Total Users: ${users.length}`);
  console.log(`Google Signups: ${users.filter(u => u.signup_method === 'Google').length}`);
  console.log(`Email Signups: ${users.filter(u => u.signup_method === 'Email').length}`);
  console.log(`Detailed Aptitude Tests: ${detailedAptResults.length}`);
  console.log(`Legacy Aptitude Tests: ${legacyAptResults.length}`);
  console.log(`Coding Attempts: ${codeResults.length}`);
  
  // Calculate success rates
  const totalCodingAttempts = codeResults.length;
  const successfulCoding = codeResults.filter(r => r.passed_tests === r.total_tests).length;
  const codingSuccessRate = totalCodingAttempts > 0 ? Math.round((successfulCoding / totalCodingAttempts) * 100) : 0;
  
  console.log(`Coding Success Rate: ${codingSuccessRate}%`);
  console.log('─'.repeat(50));
  
  db.close();
}