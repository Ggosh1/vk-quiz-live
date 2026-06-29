import assert from 'node:assert/strict';
import { io } from 'socket.io-client';

const base = process.env.TEST_URL || 'http://localhost:3001';
const unique = Date.now();

async function request(path, { token, ...options } = {}) {
  const response = await fetch(`${base}/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const body = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}

async function register(role) {
  return request('/auth/register', { method: 'POST', body: JSON.stringify({ name: `E2E ${role}`, email: `e2e-${role}-${unique}@example.test`, password: 'test1234', role }) });
}

function connect(token) {
  return new Promise((resolve, reject) => {
    const socket = io(base, { auth: { token }, transports: ['websocket'] });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function emit(socket, event, payload = {}) {
  return new Promise((resolve, reject) => socket.emit(event, payload, (response) => response?.error ? reject(new Error(response.error)) : resolve(response)));
}

const host = await register('organizer');
const player = await register('participant');
const { quiz } = await request('/quizzes', { token: host.token, method: 'POST', body: JSON.stringify({ title: 'E2E realtime', category: 'Тест', timeLimit: 5, rules: 'Тест' }) });
await request(`/quizzes/${quiz.id}/questions`, { token: host.token, method: 'POST', body: JSON.stringify({ text: '2 + 2?', type: 'single', options: ['3', '4'], correct: [1], points: 1000 }) });
const { roomCode } = await request(`/quizzes/${quiz.id}/sessions`, { token: host.token, method: 'POST' });
const hostSocket = await connect(host.token);
const playerSocket = await connect(player.token);

const hostJoin = await emit(hostSocket, 'join-room', { code: roomCode });
const playerJoin = await emit(playerSocket, 'join-room', { code: roomCode });
assert.equal(hostJoin.isHost, true);
assert.equal(playerJoin.isHost, false);
assert.equal(playerJoin.state.players.length, 1);

await emit(hostSocket, 'host-start');
await new Promise((resolve) => setTimeout(resolve, 100));
const answer = await emit(playerSocket, 'submit-answer', { answers: [1] });
assert.equal(answer.correct, true);
assert.ok(answer.score >= 600 && answer.score <= 1000);
await emit(hostSocket, 'host-finish');
const { history } = await request('/history', { token: player.token });
assert.equal(history[0].room_code, roomCode);
assert.equal(history[0].status, 'finished');
assert.equal(history[0].place, 1);

hostSocket.disconnect();
playerSocket.disconnect();
console.log(`✓ Realtime flow passed in room ${roomCode} (${answer.score} points)`);
