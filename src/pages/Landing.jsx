import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Header } from '../components/UI.jsx';
import { useAuth } from '../state/AuthContext.jsx';

export default function Landing() {
  const [code, setCode] = useState('');
  const navigate = useNavigate();
  const { user } = useAuth();
  function join(e) {
    e.preventDefault();
    const clean = code.replace(/\D/g, '').slice(0, 6);
    if (clean.length === 6) navigate(`/play/${clean}`);
  }
  return <div className="landing-page">
    <Header />
    <main>
      <section className="hero container">
        <div className="hero-copy">
          <div className="eyebrow"><span /> Живые квизы без скучных пауз</div>
          <h1>Вопрос на экране.<br/><em>Азарт в зале.</em></h1>
          <p>Создавайте интерактивные викторины, собирайте участников по коду и наблюдайте, как лидерборд меняется в реальном времени.</p>
          <div className="hero-actions">
            <Link className="btn btn-primary btn-large" to={user?.role === 'organizer' ? '/quizzes/new' : '/auth?mode=register&role=organizer'}>Создать квиз <span>→</span></Link>
            <a className="text-link" href="#how">Как это работает</a>
          </div>
          <div className="trust-row"><span>⚡ Мгновенные ответы</span><span>♟ До 100 участников</span><span>⌁ Работает в браузере</span></div>
        </div>
        <div className="join-card-wrap">
          <div className="floating-badge badge-one">+940 <small>баллов</small></div>
          <div className="floating-badge badge-two">🏆 <small>1 место</small></div>
          <form className="join-card" onSubmit={join}>
            <div className="orb orb-a"/><div className="orb orb-b"/>
            <span className="join-icon">⌁</span>
            <h2>Войти в игру</h2>
            <p>Введите шестизначный код с экрана</p>
            <input aria-label="Код комнаты" className="room-input" inputMode="numeric" placeholder="000 000" value={code.replace(/(\d{3})(?=\d)/, '$1 ')} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}/>
            <button className="btn btn-accent btn-large btn-block" disabled={code.length !== 6}>Присоединиться</button>
            <small>Аккаунт участника понадобится на следующем шаге</small>
          </form>
        </div>
      </section>
      <section className="stats-strip"><div className="container stats"><div><strong>1 код</strong><span>для входа</span></div><i/><div><strong>0 сек</strong><span>на установку</span></div><i/><div><strong>100%</strong><span>живой азарт</span></div></div></section>
      <section id="how" className="how container">
        <div className="section-kicker">Три шага до игры</div><h2>От идеи до лидерборда</h2>
        <div className="steps"><article><b>01</b><span className="step-icon">✎</span><h3>Соберите квиз</h3><p>Добавьте текст, изображения, одиночные или множественные ответы.</p></article><article><b>02</b><span className="step-icon">⌁</span><h3>Покажите код</h3><p>Участники входят с телефона — никаких ссылок и установок.</p></article><article><b>03</b><span className="step-icon">↗</span><h3>Играйте вживую</h3><p>Вопросы, баллы и лидерборд синхронизируются мгновенно.</p></article></div>
      </section>
      <section className="cta container"><div><span>ГОТОВЫ ПРОВЕРИТЬ?</span><h2>Пусть победит<br/>самый быстрый.</h2></div><Link className="btn btn-light btn-large" to={user ? '/dashboard' : '/auth?mode=register'}>Начать бесплатно →</Link></section>
    </main>
    <footer><div className="container"><span>ВКвиз · MVP 2026</span><span>React · Node.js · Socket.IO · SQLite</span></div></footer>
  </div>;
}
