import {StrictMode,lazy,Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import Order from './Order';
import './styles.css';
const Admin = lazy(() => import('./Admin'));
const Board = lazy(() => import('./Leaderboard'));
const isAdmin = /admin/i.test(location.pathname) || location.hash === '#admin';
const isBoard = /leaderboard/i.test(location.pathname) || location.hash === '#leaderboard';
createRoot(document.getElementById('root')).render(
  <StrictMode>{isAdmin
    ? <Suspense fallback={<p className="center">Loading…</p>}><Admin /></Suspense>
    : isBoard
    ? <Suspense fallback={<p className="center">Loading…</p>}><Board /></Suspense>
    : <Order />}</StrictMode>);