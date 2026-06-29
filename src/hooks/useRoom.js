import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { getToken } from '../lib/api.js';

export function useRoom(code) {
  const socketRef = useRef(null);
  const [state, setState] = useState(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [answerResult, setAnswerResult] = useState(null);
  const [reveal, setReveal] = useState(null);

  useEffect(() => {
    const socket = io({ auth: { token: getToken() }, transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('connect', () => socket.emit('join-room', { code }, (response) => {
      if (response.error) setError(response.error); else { setConnected(true); setState(response.state); }
    }));
    socket.on('connect_error', (event) => setError(event.message));
    socket.on('room-state', setState);
    socket.on('question-started', (next) => { setState(next); setAnswerResult(null); setReveal(null); });
    socket.on('answer-accepted', setAnswerResult);
    socket.on('question-revealed', setReveal);
    socket.on('session-finished', ({ leaderboard }) => setState((prev) => prev ? { ...prev, status: 'finished', players: leaderboard } : prev));
    return () => socket.disconnect();
  }, [code]);

  const emit = (event, payload = {}) => new Promise((resolve, reject) => {
    if (!socketRef.current) return reject(new Error('Нет соединения'));
    socketRef.current.emit(event, payload, (response = {}) => response.error ? reject(new Error(response.error)) : resolve(response));
  });

  return { state, connected, error, setError, answerResult, reveal, emit };
}

export function useCountdown(endsAt, active) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const tick = () => setSeconds(active && endsAt ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)) : 0);
    tick(); const timer = setInterval(tick, 200); return () => clearInterval(timer);
  }, [endsAt, active]);
  return seconds;
}
