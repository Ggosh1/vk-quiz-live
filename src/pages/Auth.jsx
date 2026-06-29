import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Field, Logo, Toast } from '../components/UI.jsx';
import { useAuth } from '../state/AuthContext.jsx';

export default function Auth() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get('mode') === 'register' ? 'register' : 'login');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: params.get('role') === 'organizer' ? 'organizer' : 'participant' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  if (auth.user) return <Navigate to="/dashboard" replace />;
  const update = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));
  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const user = await auth[mode](form);
      const destination = location.state?.from;
      navigate(destination && (!destination.startsWith('/play') || user.role === 'participant') ? destination : '/dashboard', { replace: true });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <div className="auth-page">
    <div className="auth-aside"><Logo /><div><div className="eyebrow light"><span/> Ваша игра — ваши правила</div><h1>Превратите аудиторию в <em>команду игроков.</em></h1><p>Создавайте квизы и получайте честные результаты в реальном времени.</p></div><div className="quote">«Интерфейс понятен без инструкций — гости подключились за минуту.»<small>Команда мероприятий</small></div></div>
    <main className="auth-main">
      <Link className="auth-back" to="/">← На главную</Link>
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-tabs"><button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Вход</button><button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Регистрация</button></div>
        <h2>{mode === 'login' ? 'С возвращением!' : 'Создайте аккаунт'}</h2><p>{mode === 'login' ? 'Продолжим с того места, где остановились.' : 'Один шаг — и можно запускать игру.'}</p>
        {mode === 'register' && <Field label="Ваше имя"><input required value={form.name} onChange={update('name')} placeholder="Например, Анна" /></Field>}
        <Field label="Email"><input required type="email" value={form.email} onChange={update('email')} placeholder="name@example.com" /></Field>
        <Field label="Пароль"><input required minLength="6" type="password" value={form.password} onChange={update('password')} placeholder="Не короче 6 символов" /></Field>
        {mode === 'register' && <Field label="Как будете использовать ВКвиз?"><div className="role-picker"><button type="button" className={form.role === 'participant' ? 'active' : ''} onClick={() => setForm((prev) => ({ ...prev, role: 'participant' }))}><span>⚡</span><b>Участник</b><small>Играть и побеждать</small></button><button type="button" className={form.role === 'organizer' ? 'active' : ''} onClick={() => setForm((prev) => ({ ...prev, role: 'organizer' }))}><span>✦</span><b>Организатор</b><small>Создавать квизы</small></button></div></Field>}
        <button className="btn btn-primary btn-large btn-block" disabled={busy}>{busy ? 'Подождите…' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}</button>
        {mode === 'login' && <div className="demo-hint"><b>Демо-доступ</b><span>host@vkquiz.ru / demo1234</span><span>player@vkquiz.ru / demo1234</span></div>}
      </form>
    </main>
    <Toast message={error} onClose={() => setError('')} />
  </div>;
}
