import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { ConfirmDialog, Empty, Header, Loader, Toast } from '../components/UI.jsx';
import { useAuth } from '../state/AuthContext.jsx';

const date = (value) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value}Z`));

export default function Dashboard() {
  const { user } = useAuth();
  const [quizzes, setQuizzes] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [deleting, setDeleting] = useState(null);
  const navigate = useNavigate();
  async function load() {
    setLoading(true);
    try {
      const [quizData, historyData] = await Promise.all([user.role === 'organizer' ? api('/quizzes') : Promise.resolve({ quizzes: [] }), api('/history')]);
      setQuizzes(quizData.quizzes); setHistory(historyData.history);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [user.id]);
  async function removeQuiz() {
    try { await api(`/quizzes/${deleting.id}`, { method: 'DELETE' }); setDeleting(null); load(); } catch (e) { setError(e.message); }
  }
  async function launch(id) {
    try { const { roomCode } = await api(`/quizzes/${id}/sessions`, { method: 'POST' }); navigate(`/host/${roomCode}`); } catch (e) { setError(e.message); }
  }
  if (loading) return <><Header/><Loader /></>;
  const isHost = user.role === 'organizer';
  const completed = history.filter((item) => item.status === 'finished').length;
  return <div className="app-page">
    <Header />
    <main className="dashboard container">
      <section className="dashboard-head"><div><div className="eyebrow"><span/> {isHost ? 'Панель организатора' : 'Кабинет участника'}</div><h1>Привет, {user.name.split(' ')[0]}!</h1><p>{isHost ? 'Здесь рождаются игры, о которых потом спорят.' : 'Готовы подняться на вершину лидерборда?'}</p></div>{isHost ? <Link to="/quizzes/new" className="btn btn-primary btn-large">＋ Новый квиз</Link> : <form className="quick-join" onSubmit={(e) => {e.preventDefault(); if (joinCode.length === 6) navigate(`/play/${joinCode}`)}}><input aria-label="Код комнаты" placeholder="Код комнаты" value={joinCode} onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}/><button className="btn btn-accent" disabled={joinCode.length !== 6}>Войти</button></form>}</section>
      <section className="metric-row"><div><span className="metric-icon blue">{isHost ? '✦' : '⚡'}</span><span><strong>{isHost ? quizzes.length : history.length}</strong><small>{isHost ? 'квизов создано' : 'игр сыграно'}</small></span></div><div><span className="metric-icon violet">⌁</span><span><strong>{completed}</strong><small>завершено</small></span></div><div><span className="metric-icon coral">↗</span><span><strong>{isHost ? history.reduce((sum, x) => sum + x.player_count, 0) : Math.max(0, ...history.map((x) => x.score || 0))}</strong><small>{isHost ? 'участников всего' : 'лучший результат'}</small></span></div></section>
      {isHost && <section className="section-block"><div className="section-heading"><div><h2>Мои квизы</h2><p>Редактируйте, запускайте и наблюдайте за результатами</p></div></div>{quizzes.length ? <div className="quiz-grid">{quizzes.map((quiz, index) => <article className="quiz-card" key={quiz.id}><div className={`quiz-cover cover-${index % 4}`}><span>{quiz.category}</span><b>{['◒','◇','✦','⌁'][index % 4]}</b></div><div className="quiz-body"><h3>{quiz.title}</h3><p>{quiz.description || 'Без описания'}</p><div className="quiz-meta"><span>▤ {quiz.question_count} вопросов</span><span>⌁ {quiz.session_count} запусков</span></div><div className="quiz-actions"><button className="btn btn-primary" onClick={() => launch(quiz.id)}>Запустить</button><Link className="icon-btn" aria-label="Редактировать" to={`/quizzes/${quiz.id}`}>✎</Link><button className="icon-btn danger" aria-label="Удалить" onClick={() => setDeleting(quiz)}>⌫</button></div></div></article>)}</div> : <Empty title="Здесь пока тихо" text="Создайте первый квиз — три демо-вопроса уже подскажут формат." action={<Link className="btn btn-primary" to="/quizzes/new">Создать квиз</Link>} />}</section>}
      <section className="section-block"><div className="section-heading"><div><h2>{isHost ? 'История запусков' : 'История игр'}</h2><p>{isHost ? 'Последние комнаты и их результаты' : 'Ваши очки и места в прошедших квизах'}</p></div></div>{history.length ? <div className="history-table"><div className="history-row history-header"><span>Квиз</span><span>Дата</span><span>{isHost ? 'Игроки' : 'Место'}</span><span>{isHost ? 'Лучший счёт' : 'Баллы'}</span><span>Статус</span></div>{history.map((item) => <div className="history-row" key={item.id}><strong>{item.title}<small>Комната {item.room_code}</small></strong><span>{date(item.created_at)}</span><span>{isHost ? item.player_count : `#${item.place}`}</span><span>{isHost ? item.top_score : item.score}</span><span><i className={`status-dot ${item.status}`} />{{lobby:'Лобби',active:'Идёт',revealing:'Идёт',finished:'Завершён'}[item.status]}</span></div>)}</div> : <Empty icon="↗" title="История появится после первой игры" text={isHost ? 'Запустите один из квизов и пригласите участников.' : 'Введите код комнаты, чтобы начать.'} />}</section>
    </main>
    {deleting && <ConfirmDialog title="Удалить квиз?" text={`«${deleting.title}» и вся история его запусков будут удалены безвозвратно.`} onCancel={() => setDeleting(null)} onConfirm={removeQuiz}/>}<Toast message={error} onClose={() => setError('')} />
  </div>;
}
