import { Link } from 'react-router-dom';
import Logo from '../components/Logo.jsx';

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="text-center">
        <Logo />
        <h1 className="mt-6 text-5xl font-extrabold text-slate-900 dark:text-white">404</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">That page doesn’t exist.</p>
        <Link to="/" className="btn-primary mt-6">Back to home</Link>
      </div>
    </div>
  );
}
