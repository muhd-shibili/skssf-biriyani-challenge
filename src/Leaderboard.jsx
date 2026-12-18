import {useState,useEffect,useCallback,useMemo} from 'react';
import {post} from './api';
import {useCount,hue} from './hooks';

function Row({p,rank,max,metric,ready}) {
  const v = metric==='orders' ? p.orders : p.biryani, n = useCount(v);
  return <li className={'lrow r'+rank} style={{'--i':Math.min(rank,10)}}>
    <span className="rk">{rank<=3 && v>0 ? ['🥇','🥈','🥉'][rank-1] : rank}</span>
    <span className="av" style={{background:`hsl(${hue(p.name)} 60% 42%)`}}>{p.name.slice(0,1).toUpperCase()}</span>
    <div className="lm"><b>{p.name}</b>
      <div className="bar"><i style={{width: ready && max ? `${v ? Math.max(6, v/max*100) : 0}%` : '0%'}}/></div>
      <small>{p.orders} order{p.orders===1?'':'s'} · {p.biryani} biryani</small></div>
    <span className="lv">{n}</span>
  </li>;
}

export default function Leaderboard() {
  const [board,setBoard] = useState(null), [metric,setMetric] = useState('orders'), [ready,setReady] = useState(false), [err,setErr] = useState(''), [at,setAt] = useState(null);
  const load = useCallback(async () => {
    try { const j = await post({action:'leaderboard'}); if (!j.ok) throw new Error('x');
      setBoard(j.board); setErr(''); setAt(new Date()); setTimeout(()=>setReady(true),80); }
    catch { setErr('Could not load. Retrying…'); }
  },[]);
  useEffect(()=>{ document.title='Top order takers – Biryani Challenge'; load(); const t = setInterval(load,30000); return ()=>clearInterval(t); },[load]);
  const sorted = useMemo(()=>board && [...board].sort((a,b)=>metric==='orders' ? (b.orders-a.orders||b.biryani-a.biryani) : (b.biryani-a.biryani||b.orders-a.orders)),[board,metric]);
  const max = sorted ? Math.max(0,...sorted.map(p=>metric==='orders'?p.orders:p.biryani)) : 0;
  const tot = (board||[]).reduce((s,p)=>({o:s.o+p.orders,b:s.b+p.biryani}),{o:0,b:0});
  const sw = m => { setReady(false); setMetric(m); setTimeout(()=>setReady(true),60); };
  return <>
    <main className="wrap">
      <p className="tag">🏆 ഏറ്റവും കൂടുതൽ ഓർഡർ എടുത്തവർ<br/>Top order takers</p>
      <h1 className="title ttl">ബിരിയാണി ചലഞ്ച്</h1>
      <div className="dline"><span>{tot.o} orders</span><span>{tot.b} biryani</span></div>
      <section className="card lbc">
        <div className="segm two" data-v={metric} role="group" aria-label="Rank by"><i/>
          <button className={metric==='orders'?'on':''} onClick={()=>sw('orders')}>By orders</button>
          <button className={metric==='biryani'?'on':''} onClick={()=>sw('biryani')}>By biryani</button></div>
        {err && <p className="err">{err}</p>}
        {!sorted ? <div className="skel">{[1,2,3].map(i=><div key={i}/>)}</div> :
          !sorted.length ? <p className="center">No orders yet — be the first!</p> :
          <ul className="lbk">{sorted.map((p,i)=><Row key={p.name} p={p} rank={i+1} max={max} metric={metric} ready={ready}/>)}</ul>}
        <p className="upd">{at ? 'Updated '+at.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+' · refreshes automatically' : ''}</p>
        <a className="back" href="#home">← Place an order</a>
      </section>
    </main>
    <footer>SKSSF ഹാജിറോഡ് ശാഖ<br/><a href="tel:+918301962235">83019 62235</a> · <a href="tel:+918590613541">85906 13541</a></footer>
  </>;
}
