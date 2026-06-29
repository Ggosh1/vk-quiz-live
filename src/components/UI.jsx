import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../state/AuthContext.jsx';

export const Logo = () => <Link className="logo" to="/"><span className="logo-mark">V</span><span>ВКвиз</span></Link>;

export function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return <header className="site-header">
    <div className="header-inner">
      <Logo />
      <nav className="nav-links">
        {user ? <>
          <NavLink to="/dashboard">Кабинет</NavLink>
          <span className="user-chip"><span>{user.name.slice(0, 1).toUpperCase()}</span>{user.name}</span>
          <button className="btn btn-ghost btn-small" onClick={() => { logout(); navigate('/'); }}>Выйти</button>
        </> : <>
          <Link to="/auth" className="btn btn-ghost btn-small">Войти</Link>
          <Link to="/auth?mode=register" className="btn btn-primary btn-small">Регистрация</Link>
        </>}
      </nav>
    </div>
  </header>;
}

export function Field({ label, hint, children }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Loader({ label = 'Загружаем…' }) {
  return <div className="loader-wrap"><span className="loader" />{label}</div>;
}

export function Empty({ icon = '✦', title, text, action }) {
  return <div className="empty"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{text}</p>{action}</div>;
}

export function Toast({ message, kind = 'error', onClose }) {
  if (!message) return null;
  return <div className={`toast toast-${kind}`} role="alert"><span>{kind === 'error' ? '!' : '✓'}</span>{message}<button onClick={onClose}>×</button></div>;
}

export function ConfirmDialog({ title, text, onConfirm, onCancel }) {
  return <div className="modal-backdrop" onMouseDown={onCancel}>
    <div className="modal" onMouseDown={(e) => e.stopPropagation()}><h2>{title}</h2><p>{text}</p><div className="modal-actions"><button className="btn btn-ghost" onClick={onCancel}>Отмена</button><button className="btn btn-danger" onClick={onConfirm}>Удалить</button></div></div>
  </div>;
}
