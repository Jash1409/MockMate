require('dotenv').config();
const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const { OAuth2Client } = require('google-auth-library');

// Function to get IST timestamp
function getISTTimestamp() {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000; // IST is UTC+5:30
  const istTime = new Date(now.getTime() + istOffset);
  return istTime.toISOString().replace('T', ' ').substring(0, 19);
}

// Email configuration (using Gmail SMTP)
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER || 'your-email@gmail.com', // Set this in environment variables
    pass: process.env.EMAIL_PASS || 'your-app-password' // Use App Password, not regular password
  }
});

// Store OTPs temporarily (in production, use Redis or database)
const otpStore = new Map();

// Google OAuth Configuration
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '125231093512-5t6jbss40319igbv98lp7dt46mijrhf5.apps.googleusercontent.com';
const client = new OAuth2Client(GOOGLE_CLIENT_ID);

// Function to generate 6-digit OTP
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Function to verify Google OAuth token
async function verifyGoogleToken(token) {
  try {
    console.log('Verifying token with Client ID:', GOOGLE_CLIENT_ID);
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    console.log('Token verified successfully for:', payload.email);
    return {
      googleId: payload.sub,
      email: payload.email,
      name: payload.name,
      picture: payload.picture
    };
  } catch (error) {
    console.error('Error verifying Google token:', error);
    console.error('Expected audience:', GOOGLE_CLIENT_ID);
    return null;
  }
}

// Function to send OTP email
async function sendOTPEmail(email, otp) {
  const mailOptions = {
    from: process.env.EMAIL_USER || 'your-email@gmail.com',
    to: email,
    subject: 'Password Reset OTP - MockMate',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #4f46e5;">Password Reset Request</h2>
        <p>You requested to reset your password for MockMate. Use the following OTP to proceed:</p>
        <div style="background: #f3f4f6; padding: 20px; text-align: center; margin: 20px 0;">
          <h1 style="color: #4f46e5; font-size: 32px; letter-spacing: 5px; margin: 0;">${otp}</h1>
        </div>
        <p><strong>This OTP will expire in 5 minutes.</strong></p>
        <p>If you didn't request this password reset, please ignore this email.</p>
        <hr style="margin: 20px 0;">
        <p style="color: #666; font-size: 12px;">This is an automated message from MockMate.</p>
      </div>
    `
  };

  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error('Error sending email:', error);
    return false;
  }
}

const app = express();
app.use(cors({
  origin: ['http://localhost:3000', 'http://127.0.0.1:3000', 'file://'],
  credentials: true
}));
app.use(express.json());

// API routes should be defined BEFORE static file serving

// Create/open database file
const db = new sqlite3.Database(path.join(__dirname, 'signups.db'));
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS signups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      email TEXT UNIQUE,
      password_hash TEXT,
      google_id TEXT,
      created_at DATETIME DEFAULT (datetime('now', '+5 hours 30 minutes'))
    )
  `);
  
  // Add google_id column if it doesn't exist (for existing databases)
  db.run(`ALTER TABLE signups ADD COLUMN google_id TEXT`, (err) => {
    if (err && !err.message.includes('duplicate column name')) {
      console.error('Error adding google_id column:', err);
    }
  });

  db.run(`
    CREATE TABLE IF NOT EXISTS aptitude_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      score INTEGER NOT NULL,
      total INTEGER NOT NULL,
      category TEXT,
      taken_at DATETIME DEFAULT (datetime('now', '+5 hours 30 minutes')),
      FOREIGN KEY(user_id) REFERENCES signups(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS coding_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      problem TEXT,
      passed_tests INTEGER,
      total_tests INTEGER,
      language TEXT,
      duration_seconds INTEGER,
      taken_at DATETIME DEFAULT (datetime('now', '+5 hours 30 minutes')),
      FOREIGN KEY(user_id) REFERENCES signups(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS aptitude_test_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      test_id TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      test_number INTEGER NOT NULL,
      question_count INTEGER NOT NULL,
      score INTEGER NOT NULL,
      total_questions INTEGER NOT NULL,
      time_taken_seconds INTEGER NOT NULL,
      questions_data TEXT NOT NULL,
      taken_at DATETIME DEFAULT (datetime('now', '+5 hours 30 minutes')),
      FOREIGN KEY(user_id) REFERENCES signups(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS user_test_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      difficulty TEXT NOT NULL,
      test_number INTEGER NOT NULL,
      unlocked BOOLEAN DEFAULT FALSE,
      completed BOOLEAN DEFAULT FALSE,
      best_score INTEGER DEFAULT 0,
      last_attempted DATETIME,
      FOREIGN KEY(user_id) REFERENCES signups(id),
      UNIQUE(user_id, difficulty, test_number)
    )
  `);
});

// Google OAuth Signup/Signin endpoint
app.post('/api/google-auth', async (req, res) => {
  const { token, action } = req.body; // action: 'signup' or 'signin'
  
  if (!token) {
    return res.status(400).json({ error: 'Google token is required' });
  }

  try {
    const googleUser = await verifyGoogleToken(token);
    if (!googleUser) {
      return res.status(400).json({ error: 'Invalid Google token' });
    }

    // Check if user already exists
    db.get('SELECT * FROM signups WHERE email = ? OR google_id = ?', 
           [googleUser.email, googleUser.googleId], async (err, existingUser) => {
      
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      if (existingUser) {
        // User exists - sign them in
        if (action === 'signup') {
          return res.status(400).json({ 
            error: 'Account already exists. Please sign in instead.' 
          });
        }
        
        // Update Google ID if not set
        if (!existingUser.google_id) {
          db.run('UPDATE signups SET google_id = ? WHERE id = ?', 
                 [googleUser.googleId, existingUser.id]);
        }
        
        res.json({
          id: existingUser.id,
          name: existingUser.name,
          email: existingUser.email,
          message: 'Signed in successfully'
        });
      } else {
        // New user - create account
        if (action === 'signin') {
          return res.status(404).json({ 
            error: 'Account not found. Please sign up first.' 
          });
        }
        
        // Create new user
        db.run(`INSERT INTO signups (name, email, google_id, created_at) 
                VALUES (?, ?, ?, ?)`, 
               [googleUser.name, googleUser.email, googleUser.googleId, getISTTimestamp()], 
               function(err) {
          if (err) {
            return res.status(500).json({ error: 'Database error' });
          }
          
          res.json({
            id: this.lastID,
            name: googleUser.name,
            email: googleUser.email,
            message: 'Account created successfully'
          });
        });
      }
    });
  } catch (error) {
    console.error('Google auth error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
});

app.post('/api/signup', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'name, email, password required' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const istTime = getISTTimestamp();

  const stmt = db.prepare(
    'INSERT INTO signups (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)'
  );
  stmt.run(name, email, passwordHash, istTime, function (err) {
    if (err) {
      if (err.message && err.message.includes('UNIQUE')) {
        return res.status(409).json({ error: 'Email already exists' });
      }
      return res.status(500).json({ error: 'Database error' });
    }
    res.status(201).json({ id: this.lastID });
  });
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password required' });
  }

  db.get('SELECT id, name, email, password_hash FROM signups WHERE email = ?', [email], (err, row) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    if (!row) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const ok = bcrypt.compareSync(password, row.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    return res.json({ id: row.id, name: row.name, email: row.email });
  });
});

// Results APIs
app.post('/api/results/aptitude', (req, res) => {
  const { userId, score, total, category } = req.body || {};
  if (!userId || score == null || total == null) {
    return res.status(400).json({ error: 'userId, score, total required' });
  }
  const istTime = getISTTimestamp();
  const stmt = db.prepare(
    'INSERT INTO aptitude_results (user_id, score, total, category, taken_at) VALUES (?, ?, ?, ?, ?)'
  );
  stmt.run(userId, score, total, category || null, istTime, function (err) {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.status(201).json({ id: this.lastID });
  });
});

app.get('/api/results/aptitude/:userId', (req, res) => {
  const userId = Number(req.params.userId);
  db.all('SELECT * FROM aptitude_results WHERE user_id = ? ORDER BY taken_at DESC', [userId], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(rows || []);
  });
});

app.post('/api/results/coding', (req, res) => {
  const { userId, problem, passedTests, totalTests, language, durationSeconds } = req.body || {};
  if (!userId || passedTests == null || totalTests == null) {
    return res.status(400).json({ error: 'userId, passedTests, totalTests required' });
  }
  const istTime = getISTTimestamp();
  const stmt = db.prepare(
    'INSERT INTO coding_results (user_id, problem, passed_tests, total_tests, language, duration_seconds, taken_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  stmt.run(userId, problem || null, passedTests, totalTests, language || null, durationSeconds || null, istTime, function (err) {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.status(201).json({ id: this.lastID });
  });
});

app.get('/api/results/coding/:userId', (req, res) => {
  const userId = Number(req.params.userId);
  db.all('SELECT * FROM coding_results WHERE user_id = ? ORDER BY taken_at DESC', [userId], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(rows || []);
  });
});

// Forgot Password - Send OTP
app.post('/api/forgot-password', async (req, res) => {
  const { email } = req.body;
  
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  // Check if user exists
  db.get('SELECT id, email FROM signups WHERE email = ?', [email], async (err, user) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Generate OTP
    const otp = generateOTP();
    const expiry = Date.now() + 5 * 60 * 1000; // 5 minutes from now

    // Store OTP
    otpStore.set(email, { otp, expiry });

    // Send email
    const emailSent = await sendOTPEmail(email, otp);
    
    if (emailSent) {
      res.json({ message: 'OTP sent successfully' });
    } else {
      res.status(500).json({ error: 'Failed to send OTP email' });
    }
  });
});

// Verify OTP
app.post('/api/verify-otp', (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ error: 'Email and OTP are required' });
  }

  const storedData = otpStore.get(email);
  
  if (!storedData) {
    return res.status(400).json({ error: 'No OTP found for this email' });
  }

  if (Date.now() > storedData.expiry) {
    otpStore.delete(email);
    return res.status(400).json({ error: 'OTP has expired' });
  }

  if (storedData.otp !== otp) {
    return res.status(400).json({ error: 'Invalid OTP' });
  }

  // OTP is valid, mark as verified
  otpStore.set(email, { ...storedData, verified: true });
  res.json({ message: 'OTP verified successfully' });
});

// Reset Password
app.post('/api/reset-password', (req, res) => {
  const { email, newPassword } = req.body;

  if (!email || !newPassword) {
    return res.status(400).json({ error: 'Email and new password are required' });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long' });
  }

  const storedData = otpStore.get(email);
  
  if (!storedData || !storedData.verified) {
    return res.status(400).json({ error: 'Please verify OTP first' });
  }

  if (Date.now() > storedData.expiry) {
    otpStore.delete(email);
    return res.status(400).json({ error: 'OTP has expired' });
  }

  // Hash new password
  bcrypt.hash(newPassword, 10, (err, hash) => {
    if (err) {
      return res.status(500).json({ error: 'Error hashing password' });
    }

    // Update password in database
    db.run('UPDATE signups SET password_hash = ? WHERE email = ?', [hash, email], function(err) {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      if (this.changes === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      // Remove OTP from store
      otpStore.delete(email);
      res.json({ message: 'Password reset successfully' });
    });
  });
});

// Save detailed aptitude test results
app.post('/api/aptitude-test-results', (req, res) => {
  const { userId, testId, difficulty, testNumber, questionCount, score, totalQuestions, timeTakenSeconds, questionsData } = req.body || {};
  
  if (!userId || !testId || !difficulty || !testNumber || !questionCount || score == null || !totalQuestions || !timeTakenSeconds || !questionsData) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const questionsDataJson = JSON.stringify(questionsData);
  const currentTime = new Date().toISOString();
  
  db.run(
    'INSERT INTO aptitude_test_results (user_id, test_id, difficulty, test_number, question_count, score, total_questions, time_taken_seconds, questions_data, taken_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [userId, testId, difficulty, testNumber, questionCount, score, totalQuestions, timeTakenSeconds, questionsDataJson, currentTime],
    function(err) {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error' });
      }
      
      // Update test progress and check for unlocks
      updateTestProgress(userId, difficulty, testNumber, score, totalQuestions, currentTime);
      
      console.log('Test result saved successfully with ID:', this.lastID);
      res.json({ message: 'Test results saved successfully', testId: this.lastID });
    }
  );
});

// Update test progress and handle unlocking
function updateTestProgress(userId, difficulty, testNumber, score, totalQuestions, currentTime) {
  const percentage = Math.round((score / totalQuestions) * 100);
  
  // Update current test progress
  db.run(
    'INSERT OR REPLACE INTO user_test_progress (user_id, difficulty, test_number, unlocked, completed, best_score, last_attempted) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [userId, difficulty, testNumber, true, true, Math.max(score, 0), currentTime],
    function(err) {
      if (err) {
        console.error('Error updating test progress:', err);
        return;
      }
      
      // Check if next test should be unlocked (75% threshold)
      if (percentage >= 75 && testNumber < 3) {
        const nextTestNumber = testNumber + 1;
        
        // First check if the next test row exists, if not create it
        db.get(
          'SELECT * FROM user_test_progress WHERE user_id = ? AND difficulty = ? AND test_number = ?',
          [userId, difficulty, nextTestNumber],
          function(err, row) {
            if (err) {
              console.error('Error checking next test existence:', err);
              return;
            }
            
            if (!row) {
              // Create the row first
              db.run(
                'INSERT INTO user_test_progress (user_id, difficulty, test_number, unlocked, completed, best_score, last_attempted) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [userId, difficulty, nextTestNumber, true, false, 0, null],
                function(err) {
                  if (err) {
                    console.error('Error creating next test row:', err);
                  } else {
                    console.log(`Unlocked ${difficulty} Test ${nextTestNumber} for user ${userId}`);
                  }
                }
              );
            } else {
              // Update existing row
              db.run(
                'UPDATE user_test_progress SET unlocked = true WHERE user_id = ? AND difficulty = ? AND test_number = ?',
                [userId, difficulty, nextTestNumber],
                function(err) {
                  if (err) {
                    console.error('Error unlocking next test:', err);
                  } else {
                    console.log(`Unlocked ${difficulty} Test ${nextTestNumber} for user ${userId}`);
                  }
                }
              );
            }
          }
        );
      }
    }
  );
}


// Get detailed aptitude test results for a user
app.get('/api/aptitude-test-results/:userId', (req, res) => {
  const userId = req.params.userId;
  
  db.all(
    'SELECT * FROM aptitude_test_results WHERE user_id = ? ORDER BY taken_at DESC',
    [userId],
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error' });
      }
      
      // Parse the questions_data JSON for each row
      const results = rows.map(row => ({
        ...row,
        questions_data: JSON.parse(row.questions_data)
      }));
      
      res.json(results);
    }
  );
});

// Get specific test result by test ID
app.get('/api/aptitude-test-results/:userId/:testId', (req, res) => {
  const { userId, testId } = req.params;
  
  db.get(
    'SELECT * FROM aptitude_test_results WHERE user_id = ? AND test_id = ?',
    [userId, testId],
    (err, row) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error' });
      }
      
      if (!row) {
        return res.status(404).json({ error: 'Test result not found' });
      }
      
      // Parse the questions_data JSON
      const result = {
        ...row,
        questions_data: JSON.parse(row.questions_data)
      };
      
      res.json(result);
    }
  );
});

// AI Question Generation endpoint
app.post('/api/generate-questions', async (req, res) => {
  const { topic, difficulty, count = 5 } = req.body || {};
  
  if (!topic || !difficulty) {
    return res.status(400).json({ error: 'Topic and difficulty are required' });
  }

  try {
    // Using a simple AI service (you can replace this with any AI API)
    const questions = await generateQuestionsWithAI(topic, difficulty, count);
    res.json({ questions });
  } catch (error) {
    console.error('Error generating questions:', error);
    res.status(500).json({ error: 'Failed to generate questions' });
  }
});

// Simple AI question generation function
async function generateQuestionsWithAI(topic, difficulty, count) {
  // This is a mock implementation - replace with actual AI API
  const sampleQuestions = {
    'mathematics': [
      {
        question: `What is the derivative of x² + 3x + 2?`,
        answers: [
          { text: '2x + 3', correct: true },
          { text: '2x + 2', correct: false },
          { text: 'x + 3', correct: false },
          { text: '2x² + 3', correct: false }
        ],
        category: 'Calculus'
      },
      {
        question: `If a triangle has sides of length 3, 4, and 5, what type of triangle is it?`,
        answers: [
          { text: 'Right triangle', correct: true },
          { text: 'Equilateral triangle', correct: false },
          { text: 'Isosceles triangle', correct: false },
          { text: 'Scalene triangle', correct: false }
        ],
        category: 'Geometry'
      }
    ],
    'logical-reasoning': [
      {
        question: `If all roses are flowers and some flowers are red, which statement is definitely true?`,
        answers: [
          { text: 'All roses are red', correct: false },
          { text: 'Some roses are red', correct: false },
          { text: 'Some flowers are roses', correct: true },
          { text: 'All flowers are roses', correct: false }
        ],
        category: 'Logical Reasoning'
      }
    ],
    'general-knowledge': [
      {
        question: `What is the capital of Australia?`,
        answers: [
          { text: 'Sydney', correct: false },
          { text: 'Melbourne', correct: false },
          { text: 'Canberra', correct: true },
          { text: 'Perth', correct: false }
        ],
        category: 'Geography'
      }
    ]
  };

  // Return sample questions based on topic
  const topicQuestions = sampleQuestions[topic.toLowerCase()] || sampleQuestions['general-knowledge'];
  return topicQuestions.slice(0, count);
}

// Get user test progress
app.get('/api/test-progress/:userId', (req, res) => {
  const userId = req.params.userId;
  
  db.all(
    'SELECT * FROM user_test_progress WHERE user_id = ? ORDER BY difficulty, test_number',
    [userId],
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error' });
      }
      
      // Initialize progress for all tests if user is new
      if (rows.length === 0) {
        initializeUserProgress(userId, res);
        return;
      }
      
      res.json(rows);
    }
  );
});

// Initialize user progress (unlock first test of each difficulty)
function initializeUserProgress(userId, res) {
  const difficulties = ['beginner', 'intermediate', 'advanced'];
  const insertPromises = difficulties.map(difficulty => {
    return new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO user_test_progress (user_id, difficulty, test_number, unlocked, completed, best_score, last_attempted) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [userId, difficulty, 1, true, false, 0, null],
        function(err) {
          if (err) reject(err);
          else resolve();
        }
      );
    });
  });
  
  Promise.all(insertPromises)
    .then(() => {
      // Return the initialized progress
      db.all(
        'SELECT * FROM user_test_progress WHERE user_id = ? ORDER BY difficulty, test_number',
        [userId],
        (err, rows) => {
          if (err) {
            console.error('Database error:', err);
            return res.status(500).json({ error: 'Database error' });
          }
          res.json(rows);
        }
      );
    })
    .catch(err => {
      console.error('Error initializing user progress:', err);
      res.status(500).json({ error: 'Failed to initialize user progress' });
    });
}

// Get level-wise analytics
app.get('/api/analytics/:userId', (req, res) => {
  const userId = req.params.userId;
  
  db.all(
    `SELECT 
      difficulty,
      test_number,
      AVG(score) as avg_score,
      MAX(score) as best_score,
      COUNT(*) as total_attempts,
      AVG(time_taken_seconds) as avg_time
    FROM aptitude_test_results 
    WHERE user_id = ? 
    GROUP BY difficulty, test_number
    ORDER BY difficulty, test_number`,
    [userId],
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error' });
      }
      
      // Group by difficulty level
      const analytics = {
        beginner: { tests: [], overall_avg: 0 },
        intermediate: { tests: [], overall_avg: 0 },
        advanced: { tests: [], overall_avg: 0 }
      };
      
      rows.forEach(row => {
        if (analytics[row.difficulty]) {
          analytics[row.difficulty].tests.push({
            test_number: row.test_number,
            avg_score: Math.round(row.avg_score),
            best_score: row.best_score,
            total_attempts: row.total_attempts,
            avg_time: Math.round(row.avg_time)
          });
        }
      });
      
      // Calculate overall averages for each difficulty
      Object.keys(analytics).forEach(difficulty => {
        const tests = analytics[difficulty].tests;
        if (tests.length > 0) {
          const totalScore = tests.reduce((sum, test) => sum + test.avg_score, 0);
          analytics[difficulty].overall_avg = Math.round(totalScore / tests.length);
        }
      });
      
      res.json(analytics);
    }
  );
});

// Serve static files AFTER all API routes are defined
app.use(express.static(__dirname));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));


