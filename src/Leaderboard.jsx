import {useState,useEffect} from 'react';
import {post,money} from './api';
const C = window.CONFIG, P = C.PRICE;
const hue = s => [...s].reduce((a,c)=>a+c.charCodeAt(0),0)*37%360;
const MEDAL = ['🥇','🥈','🥉'];

// PUBLIC page — no login needed. Open via #leaderboard (or /leaderboard).
export default function Leaderboard() {
  const [rows,setRows] = useState(null), [err,setErr] = useState('');
  const load = () => {
    setErr('');
    post({action:'leaderboard'})
      .then(j => j.ok ? setRows(j.rows||[]) : setErr(j.error || 'Failed to load'))
      .catch(() => setErr('Could not load. Check your connection.'));
  };
  useEffect(load,[]);

  const totalO = (rows||[]).reduce((s,r)=>s+r.orders,0);
  const totalB = (rows||[]).reduce((s,r)=>s+r.biryani,0);

  return <main className="wrap">
    <p className="tag">ആരാണ് കൂടുതൽ ഓർഡർ എടുത്തത്?<br/>Who took the most orders?</p>
    <h1 className="title">🏆<br/>ലീഡർബോർഡ്</h1>
    <div className="meta"><div className="date">ബിരിയാണി ചലഞ്ച്<small>2026 ഡിസംബർ 23</small></div></div>

    {err && <section className="card"><div className="err" role="alert">{err}</div><button className="btn" onClick={load}>Retry</button></section>}
    {rows===null && !err && <p className="center">Loading…</p>}
    {rows && <section className="card">
      <div className="stats">
        <div className="stat"><b>{totalO}</b><span>Orders</span></div>
        <div className="stat"><b>{totalB}</b><span>Biryani</span></div>
        <div className="stat"><b>{rows.length}</b><span>People</span></div>
      </div>
      {!rows.length && <p className="center">No orders yet.</p>}
      <ol className="board">
        {rows.map((r,i)=><li key={r.name} style={{'--i':Math.min(i,10)}}>
          <span className="rk">{i<3 && r.orders>0 ? MEDAL[i] : i+1}</span>
          <span className="av" style={{background:`hsl(${hue(r.name)} 60% 42%)`}}>{r.name.slice(0,1).toUpperCase()}</span>
          <span className="bn"><b>{r.name}</b><small>{r.biryani} biryani · {money(r.amount)}</small></span>
          <span className="bo">{r.orders}<small>orders</small></span>
        </li>)}
      </ol>
      <a className="btn" style={{display:'block',textAlign:'center',textDecoration:'none'}} href="#">← ഓർഡർ ചെയ്യുക · Place an order</a>
    </section>}
    <footer>SKSSF ഹാജിറോഡ് ശാഖ</footer>
  </main>;
}