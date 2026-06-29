import { Link, useParams } from 'react-router-dom';
import { Loader, Logo, Toast } from '../components/UI.jsx';
import { useCountdown, useRoom } from '../hooks/useRoom.js';

function Podium({ players }) {
  const ordered = players.slice(0, 3);
  const slots = [ordered[1], ordered[0], ordered[2]];
  return <div className="podium">{slots.map((player, index) => player ? <div className={`podium-item podium-${[2,1,3][index]}`} key={player.id}><span className="avatar">{player.name[0]}</span><strong>{player.name}</strong><small>{player.score} баллов</small><div><b>{[2,1,3][index]}</b></div></div> : <div key={index} className="podium-item empty-slot"><span>?</span></div>)}</div>;
}

export default function HostRoom() {
  const { code } = useParams();
  const room = useRoom(code);
  const seconds = useCountdown(room.state?.endsAt, room.state?.status === 'active');
  if (!room.state) return <div className="game-page"><div className="game-top"><Logo/></div><Loader label="Готовим комнату…"/><Toast message={room.error}/></div>;
  const s = room.state;
  const action = async (event) => { try { await room.emit(event); } catch (e) { room.setError(e.message); } };
  return <div className="game-page host-game">
    <header className="game-top"><Logo/><div className="game-title">{s.title}<span>{s.category}</span></div><div className={`connection ${room.connected ? 'online' : ''}`}><i/>{room.connected ? 'В эфире' : 'Подключение'}</div></header>
    {s.status === 'lobby' && <main className="lobby-screen"><div className="lobby-code"><span>Код комнаты</span><strong>{code.slice(0,3)} {code.slice(3)}</strong><p>Откройте ВКвиз на телефоне и введите этот код</p></div><div className="lobby-panel"><div className="lobby-players-head"><span>Участники</span><b>{s.players.length}</b></div>{s.players.length ? <div className="player-bubbles">{s.players.map((p, i) => <span key={p.id} style={{'--delay': `${i * 50}ms`}}><i>{p.name[0]}</i>{p.name}</span>)}</div> : <div className="waiting"><span className="pulse-rings">⌁</span><h3>Ждём первых игроков</h3><p>Имена появятся здесь сразу после входа</p></div>}<button className="btn btn-accent btn-large btn-block" onClick={() => action('host-start')} disabled={!s.players.length}>Начать игру →</button><small className="start-hint">Можно начать с одним участником</small></div></main>}
    {['active','revealing'].includes(s.status) && <main className="host-question-screen"><div className="question-progress"><span>Вопрос {s.current_question_index + 1} из {s.questionCount}</span><div><i style={{ width: `${((s.current_question_index + 1) / s.questionCount) * 100}%` }}/></div><span>Ответили: {s.answerCount}/{s.players.length}</span></div><section className="host-question-card"><div className={`big-timer ${seconds <= 5 ? 'urgent' : ''}`}>{s.status === 'revealing' ? '✓' : seconds}<small>{s.status === 'revealing' ? 'ответы' : 'сек'}</small></div><h1>{s.currentQuestion?.text}</h1>{s.currentQuestion?.imageUrl && <img src={s.currentQuestion.imageUrl} alt="Иллюстрация к вопросу"/>}<div className="host-options">{s.currentQuestion?.options.map((option, index) => <div className={room.reveal?.correct?.includes(index) ? 'correct' : ''} key={index}><b>{String.fromCharCode(65 + index)}</b><span>{option}</span>{room.reveal?.correct?.includes(index) && <i>✓</i>}</div>)}</div></section><div className="host-controls"><button className="btn btn-ghost" onClick={() => action('host-finish')}>Завершить</button><span>{s.status === 'revealing' ? 'Следующий вопрос появится автоматически' : 'Ответ закрывается по таймеру'}</span><button className="btn btn-primary" onClick={() => action('host-next')}>{s.current_question_index + 1 === s.questionCount ? 'К результатам' : 'Следующий →'}</button></div></main>}
    {s.status === 'finished' && <main className="results-screen"><div className="confetti confetti-a">✦</div><div className="confetti confetti-b">●</div><span className="section-kicker">Игра завершена</span><h1>Вот это была гонка!</h1><p>{s.players.length} участников · {s.questionCount} вопросов</p><Podium players={s.players}/><div className="results-actions"><Link to="/dashboard" className="btn btn-light btn-large">В кабинет</Link></div></main>}
    <Toast message={room.error} onClose={() => room.setError('')}/>
  </div>;
}
