import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';

const databasePath = path.resolve(process.env.DATABASE_PATH || './data/quiz.db');
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

export const db = new Database(databasePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('organizer', 'participant')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS quizzes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Другое',
    time_limit INTEGER NOT NULL DEFAULT 20,
    rules TEXT NOT NULL DEFAULT 'Чем быстрее правильный ответ, тем больше баллов.',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    image_url TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL CHECK (type IN ('single', 'multiple')),
    options_json TEXT NOT NULL,
    correct_json TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 1000,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    organizer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    room_code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'active', 'revealing', 'finished')),
    current_question_index INTEGER NOT NULL DEFAULT -1,
    question_started_at INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at TEXT
  );

  CREATE TABLE IF NOT EXISTS session_players (
    session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    score INTEGER NOT NULL DEFAULT 0,
    joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (session_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    answers_json TEXT NOT NULL,
    is_correct INTEGER NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    time_ms INTEGER NOT NULL,
    answered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(session_id, question_id, user_id)
  );

  CREATE INDEX IF NOT EXISTS idx_questions_quiz ON questions(quiz_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_sessions_code ON sessions(room_code);
  CREATE INDEX IF NOT EXISTS idx_answers_session ON answers(session_id);
`);

export function seedDemo() {
  if (db.prepare('SELECT COUNT(*) count FROM users').get().count > 0) return;
  const passwordHash = bcrypt.hashSync('demo1234', 10);
  const createUser = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
  const organizerId = Number(createUser.run('Алексей Организатор', 'host@vkquiz.ru', passwordHash, 'organizer').lastInsertRowid);
  createUser.run('Мария Участник', 'player@vkquiz.ru', passwordHash, 'participant');
  const quizId = Number(db.prepare(`
    INSERT INTO quizzes (organizer_id, title, description, category, time_limit, rules)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(organizerId, 'Знатоки VK', 'Небольшая разминка про технологии и интернет-культуру', 'Технологии', 15, 'Выберите ответ до окончания таймера. За скорость начисляется бонус.').lastInsertRowid);
  const addQuestion = db.prepare(`
    INSERT INTO questions (quiz_id, text, image_url, type, options_json, correct_json, points, sort_order)
    VALUES (?, ?, '', ?, ?, ?, 1000, ?)
  `);
  addQuestion.run(quizId, 'В каком году был запущен ВКонтакте?', 'single', JSON.stringify(['2004', '2006', '2008', '2010']), JSON.stringify([1]), 0);
  addQuestion.run(quizId, 'Какие технологии используются в этом MVP?', 'multiple', JSON.stringify(['React', 'Socket.IO', 'SQLite', 'Flash']), JSON.stringify([0, 1, 2]), 1);
  addQuestion.run(quizId, 'Какой протокол помогает обновлять игру в реальном времени?', 'single', JSON.stringify(['FTP', 'WebSocket', 'SMTP', 'SSH']), JSON.stringify([1]), 2);
}

export function quizWithQuestions(id) {
  const quiz = db.prepare(`
    SELECT q.*, u.name organizer_name FROM quizzes q JOIN users u ON u.id = q.organizer_id WHERE q.id = ?
  `).get(id);
  if (!quiz) return null;
  quiz.questions = db.prepare('SELECT * FROM questions WHERE quiz_id = ? ORDER BY sort_order, id').all(id).map((question) => ({
    ...question,
    options: JSON.parse(question.options_json),
    correct: JSON.parse(question.correct_json),
  }));
  return quiz;
}

export function publicQuestion(question) {
  if (!question) return null;
  return {
    id: question.id,
    text: question.text,
    imageUrl: question.image_url,
    type: question.type,
    options: question.options,
    points: question.points,
  };
}

export function leaderboard(sessionId) {
  return db.prepare(`
    SELECT u.id, u.name, sp.score,
      COUNT(a.id) answered,
      COALESCE(SUM(a.is_correct), 0) correct
    FROM session_players sp
    JOIN users u ON u.id = sp.user_id
    LEFT JOIN answers a ON a.session_id = sp.session_id AND a.user_id = sp.user_id
    WHERE sp.session_id = ?
    GROUP BY u.id, u.name, sp.score
    ORDER BY sp.score DESC, correct DESC, sp.joined_at ASC
  `).all(sessionId);
}
