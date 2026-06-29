import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { Field, Header, Loader, Toast } from '../components/UI.jsx';

const blankQuiz = { title: '', description: '', category: 'Технологии', timeLimit: 20, rules: 'Чем быстрее правильный ответ, тем больше баллов.' };
const blankQuestion = () => ({ text: '', imageUrl: '', type: 'single', options: ['', '', '', ''], correct: [], points: 1000 });

export default function QuizBuilder() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState(blankQuiz);
  const [questions, setQuestions] = useState([]);
  const [question, setQuestion] = useState(blankQuestion());
  const [editId, setEditId] = useState(null);
  const [tab, setTab] = useState('questions');
  const [loading, setLoading] = useState(Boolean(id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (id) api(`/quizzes/${id}`).then(({ quiz: data }) => { setQuiz({ ...data, timeLimit: data.time_limit }); setQuestions(data.questions); }).catch((e) => setError(e.message)).finally(() => setLoading(false)); }, [id]);
  const validQuestion = useMemo(() => question.text.trim() && question.options.filter((x) => x.trim()).length >= 2 && question.correct.length, [question]);
  const updateQuiz = (key) => (e) => setQuiz((prev) => ({ ...prev, [key]: e.target.value }));
  const updateOption = (index, value) => setQuestion((prev) => ({ ...prev, options: prev.options.map((item, i) => i === index ? value : item) }));
  function toggleCorrect(index) {
    setQuestion((prev) => ({ ...prev, correct: prev.type === 'single' ? [index] : prev.correct.includes(index) ? prev.correct.filter((item) => item !== index) : [...prev.correct, index] }));
  }
  async function saveSettings(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      if (id) { const { quiz: data } = await api(`/quizzes/${id}`, { method: 'PUT', body: JSON.stringify(quiz) }); setQuiz({ ...data, timeLimit: data.time_limit }); }
      else { const { quiz: data } = await api('/quizzes', { method: 'POST', body: JSON.stringify(quiz) }); navigate(`/quizzes/${data.id}`, { replace: true }); }
      setTab('questions');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function saveQuestion() {
    if (!id) return setError('Сначала сохраните настройки квиза');
    setBusy(true); setError('');
    try {
      const clean = { ...question, options: question.options.map((x) => x.trim()) };
      if (editId) await api(`/questions/${editId}`, { method: 'PUT', body: JSON.stringify(clean) });
      else await api(`/quizzes/${id}/questions`, { method: 'POST', body: JSON.stringify(clean) });
      const { quiz: data } = await api(`/quizzes/${id}`); setQuestions(data.questions); setQuestion(blankQuestion()); setEditId(null);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  function edit(item) { setEditId(item.id); setQuestion({ text: item.text, imageUrl: item.image_url, type: item.type, options: item.options, correct: item.correct, points: item.points }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  async function removeQuestion(questionId) { try { await api(`/questions/${questionId}`, { method: 'DELETE' }); setQuestions((prev) => prev.filter((item) => item.id !== questionId)); } catch (e) { setError(e.message); } }
  async function launch() { try { const { roomCode } = await api(`/quizzes/${id}/sessions`, { method: 'POST' }); navigate(`/host/${roomCode}`); } catch (e) { setError(e.message); } }
  if (loading) return <><Header/><Loader/></>;
  return <div className="app-page builder-page"><Header/><main className="container builder">
    <div className="builder-head"><div><Link to="/dashboard" className="back-link">← Мои квизы</Link><h1>{id ? quiz.title || 'Редактор квиза' : 'Новый квиз'}</h1><p>{questions.length} вопросов · примерно {Math.ceil(questions.length * Number(quiz.timeLimit || 20) / 60)} мин</p></div><div className="builder-head-actions"><button className="btn btn-ghost" onClick={() => setTab(tab === 'settings' ? 'questions' : 'settings')}>⚙ Настройки</button>{id && <button className="btn btn-primary" onClick={launch} disabled={!questions.length}>Запустить →</button>}</div></div>
    <div className="builder-tabs"><button className={tab === 'questions' ? 'active' : ''} onClick={() => setTab('questions')}>Вопросы <span>{questions.length}</span></button><button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>Настройки</button></div>
    {tab === 'settings' ? <form className="settings-card" onSubmit={saveSettings}><h2>Параметры квиза</h2><div className="form-grid"><Field label="Название"><input required value={quiz.title} onChange={updateQuiz('title')} placeholder="Например, Музыкальный баттл" /></Field><Field label="Категория"><select value={quiz.category} onChange={updateQuiz('category')}><option>Технологии</option><option>Наука</option><option>Кино</option><option>Музыка</option><option>История</option><option>Спорт</option><option>Другое</option></select></Field><Field label="Описание"><textarea rows="3" value={quiz.description} onChange={updateQuiz('description')} placeholder="О чём этот квиз?" /></Field><Field label="Время на вопрос" hint={`${quiz.timeLimit} секунд`}><input type="range" min="5" max="120" step="5" value={quiz.timeLimit} onChange={updateQuiz('timeLimit')} /></Field><Field label="Правила"><textarea rows="3" value={quiz.rules} onChange={updateQuiz('rules')} /></Field></div><button className="btn btn-primary" disabled={busy}>{busy ? 'Сохраняем…' : id ? 'Сохранить настройки' : 'Создать и добавить вопросы'}</button></form> : <div className="builder-layout">
      <section className="question-editor"><div className="editor-top"><span>{editId ? 'Редактирование' : 'Новый вопрос'}</span><div className="type-toggle"><button className={question.type === 'single' ? 'active' : ''} onClick={() => setQuestion((p) => ({ ...p, type: 'single', correct: p.correct.slice(0,1) }))}>Один ответ</button><button className={question.type === 'multiple' ? 'active' : ''} onClick={() => setQuestion((p) => ({ ...p, type: 'multiple' }))}>Несколько</button></div></div><textarea className="question-text" rows="3" value={question.text} onChange={(e) => setQuestion((p) => ({ ...p, text: e.target.value }))} placeholder="Введите вопрос…"/><Field label="Изображение (необязательно)" hint="Укажите прямую ссылку на изображение"><input type="url" value={question.imageUrl} onChange={(e) => setQuestion((p) => ({ ...p, imageUrl: e.target.value }))} placeholder="https://…" /></Field>{question.imageUrl && <img className="question-preview-image" src={question.imageUrl} alt="Предпросмотр" onError={(e) => e.currentTarget.style.display = 'none'}/>}<div className="answers-label"><span>Варианты ответа</span><small>{question.type === 'single' ? 'Отметьте один правильный' : 'Отметьте все правильные'}</small></div><div className="answer-editor-grid">{question.options.map((option, index) => <div className={`answer-edit ${question.correct.includes(index) ? 'correct' : ''}`} key={index}><button className="correct-toggle" onClick={() => toggleCorrect(index)}>{question.correct.includes(index) ? '✓' : String.fromCharCode(65 + index)}</button><input value={option} onChange={(e) => updateOption(index, e.target.value)} placeholder={`Вариант ${String.fromCharCode(65 + index)}`}/></div>)}</div><div className="editor-footer"><Field label="Баллы"><select value={question.points} onChange={(e) => setQuestion((p) => ({ ...p, points: Number(e.target.value) }))}><option value="500">500</option><option value="1000">1000</option><option value="1500">1500</option></select></Field><div>{editId && <button className="btn btn-ghost" onClick={() => {setEditId(null); setQuestion(blankQuestion());}}>Отмена</button>}<button className="btn btn-accent" onClick={saveQuestion} disabled={!validQuestion || busy}>{busy ? 'Сохраняем…' : editId ? 'Сохранить вопрос' : '＋ Добавить вопрос'}</button></div></div></section>
      <aside className="question-list"><h2>Вопросы <span>{questions.length}</span></h2>{questions.length ? questions.map((item, index) => <article key={item.id}><b>{String(index + 1).padStart(2, '0')}</b><div><h3>{item.text}</h3><span>{item.type === 'single' ? 'Один ответ' : 'Несколько ответов'} · {item.points} б.</span></div><button aria-label="Редактировать" onClick={() => edit(item)}>✎</button><button aria-label="Удалить" onClick={() => removeQuestion(item.id)}>⌫</button></article>) : <div className="mini-empty">Первый вопрос появится здесь</div>}</aside>
    </div>}
  </main><Toast message={error} onClose={() => setError('')}/></div>;
}
