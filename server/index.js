import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import bcrypt from 'bcryptjs';
import { Server } from 'socket.io';
import { db, leaderboard, publicQuestion, quizWithQuestions, seedDemo } from './db.js';
import { requireAuth, requireOrganizer, readToken, signToken } from './auth.js';
import { calculateScore, normalizeAnswers } from './scoring.js';

seedDemo();
const app = express();
const server = http.createServer(app);
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',');
const io = new Server(server, { cors: { origin: allowedOrigins, credentials: true } });
const timers = new Map();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '1mb' }));

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const safeUser = (user) => ({ id: user.id, name: user.name, email: user.email, role: user.role });

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'vkquiz', timestamp: new Date().toISOString() }));

app.post('/api/auth/register', asyncRoute(async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name?.trim() || !email?.trim() || String(password || '').length < 6 || !['organizer', 'participant'].includes(role)) {
    return res.status(400).json({ error: 'Заполните все поля. Пароль — не короче 6 символов.' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail)) return res.status(409).json({ error: 'Такой email уже зарегистрирован' });
  const passwordHash = await bcrypt.hash(password, 10);
  const id = Number(db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(name.trim(), normalizedEmail, passwordHash, role).lastInsertRowid);
  const user = { id, name: name.trim(), email: normalizedEmail, role };
  res.status(201).json({ user, token: signToken(user) });
}));

app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(req.body.email || '').trim().toLowerCase());
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password_hash))) return res.status(401).json({ error: 'Неверный email или пароль' });
  res.json({ user: safeUser(user), token: signToken(user) });
}));

app.get('/api/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: safeUser(user) });
});

app.get('/api/quizzes', requireAuth, (req, res) => {
  if (req.user.role !== 'organizer') return res.json({ quizzes: [] });
  const quizzes = db.prepare(`
    SELECT q.*, COUNT(DISTINCT qu.id) question_count, COUNT(DISTINCT s.id) session_count
    FROM quizzes q LEFT JOIN questions qu ON qu.quiz_id = q.id LEFT JOIN sessions s ON s.quiz_id = q.id
    WHERE q.organizer_id = ? GROUP BY q.id ORDER BY q.updated_at DESC
  `).all(req.user.id);
  res.json({ quizzes });
});

app.post('/api/quizzes', requireAuth, requireOrganizer, (req, res) => {
  const { title, description = '', category = 'Другое', timeLimit = 20, rules = '' } = req.body;
  if (!title?.trim()) return res.status(400).json({ error: 'Укажите название квиза' });
  const id = Number(db.prepare(`INSERT INTO quizzes (organizer_id, title, description, category, time_limit, rules) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(req.user.id, title.trim(), description.trim(), category, Math.min(120, Math.max(5, Number(timeLimit))), rules.trim()).lastInsertRowid);
  res.status(201).json({ quiz: quizWithQuestions(id) });
});

app.get('/api/quizzes/:id', requireAuth, (req, res) => {
  const quiz = quizWithQuestions(req.params.id);
  if (!quiz || (req.user.role === 'organizer' && quiz.organizer_id !== req.user.id)) return res.status(404).json({ error: 'Квиз не найден' });
  res.json({ quiz });
});

app.put('/api/quizzes/:id', requireAuth, requireOrganizer, (req, res) => {
  const quiz = quizWithQuestions(req.params.id);
  if (!quiz || quiz.organizer_id !== req.user.id) return res.status(404).json({ error: 'Квиз не найден' });
  const { title, description = '', category = 'Другое', timeLimit = 20, rules = '' } = req.body;
  db.prepare(`UPDATE quizzes SET title = ?, description = ?, category = ?, time_limit = ?, rules = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
    .run(title.trim(), description.trim(), category, Math.min(120, Math.max(5, Number(timeLimit))), rules.trim(), quiz.id);
  res.json({ quiz: quizWithQuestions(quiz.id) });
});

app.delete('/api/quizzes/:id', requireAuth, requireOrganizer, (req, res) => {
  const result = db.prepare('DELETE FROM quizzes WHERE id = ? AND organizer_id = ?').run(req.params.id, req.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Квиз не найден' });
  res.status(204).end();
});

app.post('/api/quizzes/:id/questions', requireAuth, requireOrganizer, (req, res) => {
  const quiz = db.prepare('SELECT * FROM quizzes WHERE id = ? AND organizer_id = ?').get(req.params.id, req.user.id);
  if (!quiz) return res.status(404).json({ error: 'Квиз не найден' });
  const { text, imageUrl = '', type = 'single', options, correct, points = 1000 } = req.body;
  const cleanOptions = (options || []).map((item) => String(item).trim()).filter(Boolean);
  const cleanCorrect = normalizeAnswers(correct).filter((index) => index >= 0 && index < cleanOptions.length);
  if (!text?.trim() || cleanOptions.length < 2 || !cleanCorrect.length || !['single', 'multiple'].includes(type) || (type === 'single' && cleanCorrect.length !== 1)) {
    return res.status(400).json({ error: 'Проверьте текст, варианты и правильные ответы' });
  }
  const order = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 next FROM questions WHERE quiz_id = ?').get(quiz.id).next;
  const id = Number(db.prepare(`INSERT INTO questions (quiz_id, text, image_url, type, options_json, correct_json, points, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(quiz.id, text.trim(), imageUrl.trim(), type, JSON.stringify(cleanOptions), JSON.stringify(cleanCorrect), Math.max(100, Number(points)), order).lastInsertRowid);
  db.prepare('UPDATE quizzes SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(quiz.id);
  res.status(201).json({ question: quizWithQuestions(quiz.id).questions.find((item) => item.id === id) });
});

app.put('/api/questions/:id', requireAuth, requireOrganizer, (req, res) => {
  const question = db.prepare(`SELECT qu.*, q.organizer_id FROM questions qu JOIN quizzes q ON q.id = qu.quiz_id WHERE qu.id = ?`).get(req.params.id);
  if (!question || question.organizer_id !== req.user.id) return res.status(404).json({ error: 'Вопрос не найден' });
  const { text, imageUrl = '', type = 'single', options, correct, points = 1000 } = req.body;
  const cleanOptions = (options || []).map((item) => String(item).trim()).filter(Boolean);
  const cleanCorrect = normalizeAnswers(correct).filter((index) => index >= 0 && index < cleanOptions.length);
  if (!text?.trim() || cleanOptions.length < 2 || !cleanCorrect.length || (type === 'single' && cleanCorrect.length !== 1)) return res.status(400).json({ error: 'Проверьте вопрос и ответы' });
  db.prepare(`UPDATE questions SET text = ?, image_url = ?, type = ?, options_json = ?, correct_json = ?, points = ? WHERE id = ?`)
    .run(text.trim(), imageUrl.trim(), type, JSON.stringify(cleanOptions), JSON.stringify(cleanCorrect), Math.max(100, Number(points)), question.id);
  res.json({ question: quizWithQuestions(question.quiz_id).questions.find((item) => item.id === question.id) });
});

app.delete('/api/questions/:id', requireAuth, requireOrganizer, (req, res) => {
  const result = db.prepare(`DELETE FROM questions WHERE id = ? AND quiz_id IN (SELECT id FROM quizzes WHERE organizer_id = ?)`).run(req.params.id, req.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Вопрос не найден' });
  res.status(204).end();
});

function generateRoomCode() {
  let code;
  do code = String(Math.floor(100000 + Math.random() * 900000)); while (db.prepare('SELECT id FROM sessions WHERE room_code = ?').get(code));
  return code;
}

app.post('/api/quizzes/:id/sessions', requireAuth, requireOrganizer, (req, res) => {
  const quiz = quizWithQuestions(req.params.id);
  if (!quiz || quiz.organizer_id !== req.user.id) return res.status(404).json({ error: 'Квиз не найден' });
  if (!quiz.questions.length) return res.status(400).json({ error: 'Добавьте хотя бы один вопрос' });
  const roomCode = generateRoomCode();
  db.prepare('INSERT INTO sessions (quiz_id, organizer_id, room_code) VALUES (?, ?, ?)').run(quiz.id, req.user.id, roomCode);
  res.status(201).json({ roomCode });
});

app.get('/api/sessions/:code', requireAuth, (req, res) => {
  const session = db.prepare(`SELECT s.*, q.title, q.description, q.category, q.time_limit, q.rules, (SELECT COUNT(*) FROM session_players WHERE session_id = s.id) player_count FROM sessions s JOIN quizzes q ON q.id = s.quiz_id WHERE s.room_code = ?`).get(req.params.code);
  if (!session) return res.status(404).json({ error: 'Комната не найдена' });
  res.json({ session });
});

app.get('/api/history', requireAuth, (req, res) => {
  if (req.user.role === 'organizer') {
    const history = db.prepare(`
      SELECT s.*, q.title, COUNT(DISTINCT sp.user_id) player_count, COALESCE(MAX(sp.score), 0) top_score
      FROM sessions s JOIN quizzes q ON q.id = s.quiz_id LEFT JOIN session_players sp ON sp.session_id = s.id
      WHERE s.organizer_id = ? GROUP BY s.id ORDER BY s.created_at DESC LIMIT 50
    `).all(req.user.id);
    return res.json({ history });
  }
  const history = db.prepare(`
    SELECT s.*, q.title, sp.score,
      (SELECT COUNT(*) + 1 FROM session_players other WHERE other.session_id = s.id AND other.score > sp.score) place
    FROM session_players sp JOIN sessions s ON s.id = sp.session_id JOIN quizzes q ON q.id = s.quiz_id
    WHERE sp.user_id = ? ORDER BY sp.joined_at DESC LIMIT 50
  `).all(req.user.id);
  res.json({ history });
});

function sessionState(code) {
  const session = db.prepare(`SELECT s.*, q.title, q.description, q.category, q.time_limit, q.rules FROM sessions s JOIN quizzes q ON q.id = s.quiz_id WHERE s.room_code = ?`).get(code);
  if (!session) return null;
  const quiz = quizWithQuestions(session.quiz_id);
  const current = quiz.questions[session.current_question_index];
  return {
    ...session,
    questionCount: quiz.questions.length,
    currentQuestion: session.status === 'active' || session.status === 'revealing' ? publicQuestion(current) : null,
    endsAt: session.question_started_at ? session.question_started_at + session.time_limit * 1000 : null,
    players: leaderboard(session.id),
    answerCount: current ? db.prepare('SELECT COUNT(*) count FROM answers WHERE session_id = ? AND question_id = ?').get(session.id, current.id).count : 0,
  };
}

function clearRoomTimers(code) {
  (timers.get(code) || []).forEach(clearTimeout);
  timers.delete(code);
}

function finishSession(code) {
  clearRoomTimers(code);
  const session = db.prepare('SELECT * FROM sessions WHERE room_code = ?').get(code);
  if (!session) return;
  db.prepare(`UPDATE sessions SET status = 'finished', ended_at = CURRENT_TIMESTAMP WHERE id = ?`).run(session.id);
  io.to(code).emit('session-finished', { leaderboard: leaderboard(session.id) });
  io.to(code).emit('room-state', sessionState(code));
}

function startQuestion(code, index) {
  clearRoomTimers(code);
  const session = db.prepare('SELECT * FROM sessions WHERE room_code = ?').get(code);
  if (!session) return;
  const quiz = quizWithQuestions(session.quiz_id);
  if (index >= quiz.questions.length) return finishSession(code);
  const startedAt = Date.now();
  db.prepare(`UPDATE sessions SET status = 'active', current_question_index = ?, question_started_at = ? WHERE id = ?`).run(index, startedAt, session.id);
  io.to(code).emit('question-started', sessionState(code));
  io.to(code).emit('room-state', sessionState(code));
  const revealTimer = setTimeout(() => {
    db.prepare(`UPDATE sessions SET status = 'revealing' WHERE id = ?`).run(session.id);
    const question = quiz.questions[index];
    io.to(code).emit('question-revealed', { correct: question.correct, leaderboard: leaderboard(session.id) });
    io.to(code).emit('room-state', sessionState(code));
    const nextTimer = setTimeout(() => startQuestion(code, index + 1), Math.max(1500, Number(process.env.QUESTION_REVEAL_DELAY_MS) || 4000));
    timers.set(code, [nextTimer]);
  }, quiz.time_limit * 1000);
  timers.set(code, [revealTimer]);
}

io.use((socket, next) => {
  const user = readToken(socket.handshake.auth?.token);
  if (!user) return next(new Error('Нужно войти в аккаунт'));
  socket.user = user;
  next();
});

io.on('connection', (socket) => {
  socket.on('join-room', ({ code }, done = () => {}) => {
    const roomCode = String(code || '').trim();
    const session = db.prepare('SELECT * FROM sessions WHERE room_code = ?').get(roomCode);
    if (!session) return done({ error: 'Комната не найдена' });
    const isHost = socket.user.id === session.organizer_id;
    if (!isHost && socket.user.role !== 'participant') return done({ error: 'Для участия нужен аккаунт участника' });
    if (!isHost && session.status === 'finished') return done({ error: 'Этот квиз уже завершён' });
    if (!isHost) db.prepare('INSERT OR IGNORE INTO session_players (session_id, user_id) VALUES (?, ?)').run(session.id, socket.user.id);
    socket.join(roomCode);
    socket.data.roomCode = roomCode;
    socket.data.isHost = isHost;
    io.to(roomCode).emit('room-state', sessionState(roomCode));
    done({ ok: true, isHost, state: sessionState(roomCode) });
  });

  socket.on('host-start', (_payload, done = () => {}) => {
    const code = socket.data.roomCode;
    const session = db.prepare('SELECT * FROM sessions WHERE room_code = ?').get(code);
    if (!socket.data.isHost || !session || session.status !== 'lobby') return done({ error: 'Нельзя запустить квиз' });
    startQuestion(code, 0);
    done({ ok: true });
  });

  socket.on('host-next', (_payload, done = () => {}) => {
    const code = socket.data.roomCode;
    const session = db.prepare('SELECT * FROM sessions WHERE room_code = ?').get(code);
    if (!socket.data.isHost || !session || !['active', 'revealing'].includes(session.status)) return done({ error: 'Нельзя перейти дальше' });
    startQuestion(code, session.current_question_index + 1);
    done({ ok: true });
  });

  socket.on('host-finish', (_payload, done = () => {}) => {
    const code = socket.data.roomCode;
    if (!socket.data.isHost) return done({ error: 'Недостаточно прав' });
    finishSession(code);
    done({ ok: true });
  });

  socket.on('submit-answer', ({ answers: submitted }, done = () => {}) => {
    const code = socket.data.roomCode;
    const session = db.prepare('SELECT s.*, q.time_limit FROM sessions s JOIN quizzes q ON q.id = s.quiz_id WHERE s.room_code = ?').get(code);
    if (!session || socket.data.isHost || session.status !== 'active') return done({ error: 'Ответы сейчас закрыты' });
    const quiz = quizWithQuestions(session.quiz_id);
    const question = quiz.questions[session.current_question_index];
    const elapsedMs = Date.now() - session.question_started_at;
    if (!question || elapsedMs > session.time_limit * 1000 + 750) return done({ error: 'Время вышло' });
    if (db.prepare('SELECT id FROM answers WHERE session_id = ? AND question_id = ? AND user_id = ?').get(session.id, question.id, socket.user.id)) return done({ error: 'Ответ уже принят' });
    const result = calculateScore({ submitted, correct: question.correct, points: question.points, elapsedMs, timeLimitSeconds: session.time_limit });
    const transaction = db.transaction(() => {
      db.prepare(`INSERT INTO answers (session_id, question_id, user_id, answers_json, is_correct, points, time_ms) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(session.id, question.id, socket.user.id, JSON.stringify(normalizeAnswers(submitted)), result.correct ? 1 : 0, result.score, elapsedMs);
      db.prepare('UPDATE session_players SET score = score + ? WHERE session_id = ? AND user_id = ?').run(result.score, session.id, socket.user.id);
    });
    transaction();
    socket.emit('answer-accepted', { ...result });
    io.to(code).emit('room-state', sessionState(code));
    done({ ok: true, ...result });
  });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Маршрут не найден' }));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.resolve(__dirname, '../dist');
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(distPath));
  app.get('*splat', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
}

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

const port = Number(process.env.PORT) || 3001;
server.listen(port, () => console.log(`VK Quiz server: http://localhost:${port}`));
