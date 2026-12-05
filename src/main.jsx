import {StrictMode,lazy,Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import Order from './Order';
import './styles.css';
const Admin = lazy(() => import('./Admin'));
const isAdmin = /admin/i.test(location.pathname) || location.hash === '#admin';
createRoot(document.getElementById('root')).render(
  <StrictMode>{isAdmin
    ? <Suspense fallback={<p className="center">Loading…</p>}><Admin /></Suspense>
    : <Order />}</StrictMode>);
