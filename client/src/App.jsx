import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuthStore } from './store/authStore.js';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import PreJoin from './pages/PreJoin.jsx';
import MeetingRoom from './pages/MeetingRoom.jsx';
import MeetingEnded from './pages/MeetingEnded.jsx';
import NotFound from './pages/NotFound.jsx';
import Spinner from './components/Spinner.jsx';

function Protected({ children }) {
  const { user, loading } = useAuthStore();
  const location = useLocation();
  if (loading) return <Spinner label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

export default function App() {
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route
        path="/dashboard"
        element={
          <Protected>
            <Dashboard />
          </Protected>
        }
      />
      <Route path="/m/:code" element={<PreJoin />} />
      <Route path="/m/:code/room" element={<MeetingRoom />} />
      <Route path="/m/:code/ended" element={<MeetingEnded />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
