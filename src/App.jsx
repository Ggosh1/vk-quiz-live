import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './state/AuthContext.jsx';
import { Loader } from './components/UI.jsx';
import Landing from './pages/Landing.jsx';
import Auth from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import QuizBuilder from './pages/QuizBuilder.jsx';
import HostRoom from './pages/HostRoom.jsx';
import PlayRoom from './pages/PlayRoom.jsx';

function Protected({ children, role }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loader label="Проверяем аккаунт…" />;
  if (!user) return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  if (role && user.role !== role) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return <Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/auth" element={<Auth />} />
    <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
    <Route path="/quizzes/new" element={<Protected role="organizer"><QuizBuilder /></Protected>} />
    <Route path="/quizzes/:id" element={<Protected role="organizer"><QuizBuilder /></Protected>} />
    <Route path="/host/:code" element={<Protected role="organizer"><HostRoom /></Protected>} />
    <Route path="/play/:code" element={<Protected role="participant"><PlayRoom /></Protected>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
