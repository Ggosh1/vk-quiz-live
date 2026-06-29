import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loader, Logo, Toast } from '../components/UI.jsx';
import { useCountdown, useRoom } from '../hooks/useRoom.js';
import { useAuth } from '../state/AuthContext.jsx';

export default function PlayRoom() {
  const { code } = useParams();
  const { user } = useAuth();
  const room = useRoom(code);
  const [selected, setSelected] = useState([]);
  const [sending, setSending] = useState(false);
  const seconds = useCountdown(room.state?.endsAt, room.state?.status === 'active');
  const questionId = room.state?.currentQuestion?.id;
  useEffect(() => { setSelected([]); setSending(false); }, [questionId]);
  if (!room.state) return <div className="game-page player-game"><div className="game-top"><Logo/></div><Loader label="Входим в игру…"/><Toast message={room.error}/></div>;
  const s = room.state;
  const me = s.players.find((p) => p.id === user.id);
  function toggle(index) {
    if (room.answerResult || s.status !== 'active') return;
    setSelected((prev) => s.currentQuestion.type === 'single' ? [index] : prev.includes(index) ? prev.filter((item) => item !== index) : [...prev, index]);
  }
  async function submit() { setSending(true); try { await room.emit('submit-answer', { answers: selected }); } catch (e) { room.setError(e.message); setSending(false); } }
  return <div className="game-page player-game">
    <header className="game-top"><Logo/><span className="room-mini">Комната {code}</span><span className="score-chip">★ {me?.score || 0}</span></header>
    {s.status === 'lobby' && <main className="player-wait"><div className="waiting-animation"><span>{user.name[0]}</span><i/><i/><i/></div><h1>Вы в игре!</h1><p>Ждём, когда организатор запустит первый вопрос.</p><div className="player-status"><span>✓</span><div><b>{user.name}</b><small>Подключено · игроков: {s.players.length}</small></div></div></main>}
    {['active','revealing'].includes(s.status) && <main className="player-question"><div className="player-progress"><span>{s.current_question_index + 1}/{s.questionCount}</span><div><i style={{ width: `${seconds / s.time_limit * 100}%` }}/></div><b className={seconds <= 5 ? 'urgent' : ''}>{s.status === 'revealing' ? 'Ответ!' : `${seconds} сек`}</b></div><h1>{s.currentQuestion?.text}</h1>{s.currentQuestion?.imageUrl && <img className="player-question-image" src={s.currentQuestion.imageUrl} alt="Иллюстрация к вопросу"/>}<div className="player-options">{s.currentQuestion?.options.map((option, index) => { const isCorrect = room.reveal?.correct?.includes(index); const wrong = room.reveal && selected.includes(index) && !isCorrect; return <button key={index} className={`${selected.includes(index) ? 'selected' : ''} ${isCorrect ? 'correct' : ''} ${wrong ? 'wrong' : ''}`} onClick={() => toggle(index)}><b>{String.fromCharCode(65 + index)}</b><span>{option}</span>{selected.includes(index) && !room.reveal && <i>✓</i>}{isCorrect && <i>✓</i>}{wrong && <i>×</i>}</button>})}</div>{s.status === 'active' && !room.answerResult && <button className="btn btn-accent btn-large btn-block player-submit" onClick={submit} disabled={!selected.length || sending}>{sending ? 'Отправляем…' : s.currentQuestion?.type === 'multiple' ? `Ответить · выбрано ${selected.length}` : 'Ответить'}</button>}{room.answerResult && !room.reveal && <div className="answer-locked"><span>✓</span><div><b>Ответ принят</b><small>Ждём остальных игроков</small></div></div>}{room.reveal && <div className={`answer-feedback ${room.answerResult?.correct ? 'success' : 'miss'}`}><span>{room.answerResult?.correct ? '⚡' : '○'}</span><div><b>{room.answerResult?.correct ? `+${room.answerResult.score} баллов` : 'В следующий раз получится!'}</b><small>{room.answerResult?.correct ? 'Правильно и быстро' : 'Правильный ответ отмечен зелёным'}</small></div></div>}</main>}
    {s.status === 'finished' && <main className="player-finish"><span className="finish-icon">🏆</span><h1>{s.players[0]?.id === user.id ? 'Вы победили!' : 'Квиз завершён'}</h1><p>Финальный результат</p><div className="my-place"><span>Место<strong>#{s.players.findIndex((p) => p.id === user.id) + 1}</strong></span><i/><span>Баллы<strong>{me?.score || 0}</strong></span></div><div className="mini-leaderboard">{s.players.slice(0,5).map((p,index) => <div className={p.id === user.id ? 'me' : ''} key={p.id}><b>{index + 1}</b><span>{p.name}</span><strong>{p.score}</strong></div>)}</div><Link className="btn btn-light btn-large btn-block" to="/dashboard">Вернуться в кабинет</Link></main>}
    <Toast message={room.error} onClose={() => room.setError('')}/>
  </div>;
}
