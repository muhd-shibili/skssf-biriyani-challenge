import {StrictMode,Component,lazy,Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import Order from './Order';
import './styles.css';
const Admin = lazy(() => import('./Admin'));
const Board = lazy(() => import('./Leaderboard'));
const isBoard = /leaderboard/i.test(location.pathname) || location.hash === '#leaderboard';
const isAdmin = !isBoard && (/admin/i.test(location.pathname) || location.hash === '#admin');
addEventListener('hashchange', () => location.reload());

// Shows the error instead of a blank screen if anything ever crashes while rendering
class Boundary extends Component {
  state = {err: null};
  static getDerivedStateFromError(err) { return {err}; }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="wrap"><div className="card"><h2>Something went wrong</h2>
      <p>{String(this.state.err.message || this.state.err)}</p>
      <p>If you just updated the site, make sure the latest Code.gs is deployed as a <b>New version</b> in Apps Script.</p>
      <button className="btn" onClick={() => location.reload()}>Reload</button></div></div>;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode><Boundary>{isAdmin
    ? <Suspense fallback={<p className="center">Loading…</p>}><Admin /></Suspense>
    : isBoard
    ? <Suspense fallback={<p className="center">Loading…</p>}><Board /></Suspense>
    : <Order />}</Boundary></StrictMode>);