import {useState,useMemo,useEffect,useCallback} from 'react';
import {post,money} from './api';
const C = window.CONFIG, P = C.PRICE;

function Login({done}) {
  const [pw,setPw] = useState(''), [err,setErr] = useState(''), [busy,setBusy] = useState(false);
  async function go(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const j = await post({action:'login',password:pw}); if (!j.ok) throw new Error(j.error); done(j.token); }
    catch (x) { setErr(x.message === 'Failed to fetch' ? 'Network error' : x.message); setBusy(false); }
  }
  return <form className="card login" onSubmit={go}>
    <h2>🔒 Admin login</h2>
    <div className="field"><label>Password<input type="password" value={pw} onChange={e=>setPw(e.target.value)} autoComplete="current-password" autoFocus required/></label></div>
    {err && <div className="err" role="alert">{err}</div>}
    <button className="btn" disabled={busy}>{busy?'Checking…':'Sign in'}</button>
  </form>;
}

const Chip = ({c,children}) => <span className={'chip '+c}>{children}</span>;

function Card({r,view,act}) {
  const ph = r.contact.replace(/\D/g,'');
  const msg = view==='delivery'
    ? `Hello ${r.name}, your Biryani Challenge order #${r.id} (${r.count} biryani) is out for delivery. – SKSSF Hajiroad`
    : `Hello ${r.name}, your Biryani Challenge order #${r.id} (${r.count} × ₹${P} = ₹${r.count*P}) for 23 Dec is confirmed. Thank you! – SKSSF Hajiroad`;
  return <article className={'o'+(r.status==='Cancelled'?' dim':'')}>
    <div className="oh"><div><h3>{r.name}</h3><small>{r.place} · {r.contact}</small></div>
      <div className="cnt">{r.count}<small>× ₹{P} = {money(r.count*P)}</small></div></div>
    <div className="tags"><Chip c={r.status}>{r.status}</Chip><Chip c={r.payment}>{r.payment}</Chip><Chip c="who">{r.takenBy}</Chip>
      {r.delivery==='Delivered' && <Chip c="Delivered">Delivered</Chip>}
      <small className="mut">#{r.id} · {new Date(r.time).toLocaleString()}</small></div>
    <div className="acts">
      <a href={'tel:+91'+ph}>📞 Call</a>
      <a href={`https://wa.me/91${ph}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>
      {view==='delivery' ? (r.delivery==='Delivered'
        ? <button className="g" onClick={()=>act.deliver(r,false)}>Undo</button>
        : <button className="p" onClick={()=>act.deliver(r,true)}>🚚 Mark delivered</button>)
      : <>
        {r.status!=='Confirmed' && <button className="p" onClick={()=>act.status(r,'Confirmed')}>✔ Confirm</button>}
        {r.status!=='Pending' && <button onClick={()=>act.status(r,'Pending')}>Pending</button>}
        {r.status!=='Cancelled' && <button className="g" onClick={()=>act.status(r,'Cancelled')}>Cancel</button>}
        <button className="g" onClick={()=>act.del(r)}>Delete</button></>}
    </div>
  </article>;
}

function Dash({tok,out}) {
  const [rows,setRows] = useState(null), [view,setView] = useState('orders'), [toast,setToast] = useState('');
  const [F,setF] = useState({q:'',status:'',deliv:'Not Delivered',taker:'',pay:'',sort:'time',group:'takenBy'});
  const [asc,setAsc] = useState(false), [more,setMore] = useState(false), [shut,setShut] = useState({});
  const flash = m => { setToast(m); setTimeout(()=>setToast(''),2600); };
  const call = useCallback(async d => {
    const j = await post({...d,token:tok});
    if (j.error==='auth') { out(); throw new Error('Session expired'); }
    return j;
  },[tok]);
  const load = useCallback(async () => {
    try { const j = await call({action:'list'}); setRows(j.rows||[]); } catch (e) { flash(e.message); setRows(r=>r||[]); }
  },[call]);
  useEffect(()=>{load()},[load]);
  const set = k => v => setF(s=>({...s,[k]:v}));

  const patch = async (r,p,req) => {
    const prev = rows; setRows(rs=>rs.map(x=>x.id===r.id?{...x,...p}:x));
    try { const j = await call(req); if (!j.ok) throw new Error(j.error); }
    catch (e) { setRows(prev); flash(e.message || 'Failed'); }
  };
  const act = {
    status:(r,s)=>patch(r,{status:s,...(s==='Cancelled'?{delivery:'Not Delivered'}:{})},{action:'status',id:r.id,status:s}),
    deliver:(r,d)=>patch(r,{delivery:d?'Delivered':'Not Delivered'},{action:'delivery',id:r.id,delivered:d}),
    del:async r=>{ if (!confirm(`Delete order #${r.id} permanently?`)) return;
      const prev = rows; setRows(rs=>rs.filter(x=>x.id!==r.id));
      try { const j = await call({action:'delete',id:r.id}); if (!j.ok) throw new Error(j.error); } catch (e) { setRows(prev); flash(e.message); } }
  };

  const takers = useMemo(()=>[...new Set(C.COLLECTORS.concat((rows||[]).map(r=>r.takenBy)))].sort(),[rows]);
  const conf = (rows||[]).filter(r=>r.status==='Confirmed');
  const counts = useMemo(()=>{
    const c = {'':rows?.length||0,Pending:0,Confirmed:0,Cancelled:0,'Not Delivered':0,Delivered:0};
    (rows||[]).forEach(r=>{c[r.status]++; if (r.status==='Confirmed') c[r.delivery]++;});
    return c;
  },[rows]);

  const groups = useMemo(()=>{
    let v = (rows||[]).filter(r=>
      (view==='orders' ? (!F.status||r.status===F.status) : (r.status==='Confirmed'&&(!F.deliv||r.delivery===F.deliv))) &&
      (!F.taker||r.takenBy===F.taker) && (!F.pay||r.payment===F.pay) &&
      (!F.q||(r.name+r.place+r.contact+r.id+r.takenBy).toLowerCase().includes(F.q.toLowerCase())));
    v.sort((a,b)=>F.sort==='count'?a.count-b.count:String(a[F.sort]).localeCompare(String(b[F.sort]),undefined,{numeric:true}));
    if (!asc) v.reverse();
    const m = new Map(); v.forEach(r=>{const k=F.group?r[F.group]:'';(m.get(k)||m.set(k,[]).get(k)).push(r)});
    return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  },[rows,F,asc,view]);

  const exportCsv = () => {
    const h = ['id','time','name','place','contact','count','amount','status','takenBy','payment','delivery'];
    const q = s => '"'+String(s).replace(/"/g,'""')+'"';
    const t = [h.join(',')].concat(rows.map(r=>h.map(k=>q(r[k])).join(','))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff'+t],{type:'text/csv'})); a.download = 'biryani-orders.csv'; a.click();
  };

  const active = (rows||[]).filter(r=>r.status!=='Cancelled');
  const toDel = conf.filter(r=>r.delivery!=='Delivered');
  const stats = view==='orders'
    ? [[rows?.length||0,'Orders'],[conf.length,'Confirmed'],[money(active.reduce((s,r)=>s+r.count*P,0)),'Amount']]
    : [[toDel.length,'To deliver'],[toDel.reduce((s,r)=>s+r.count,0),'Biryani to deliver'],[conf.length-toDel.length,'Delivered']];
  const chips = view==='orders'
    ? [['','All'],['Pending','Pending'],['Confirmed','Confirmed'],['Cancelled','Cancelled']].map(([v,l])=>[v,l,counts[v],F.status===v,()=>set('status')(v)])
    : [['Not Delivered','To deliver'],['Delivered','Delivered'],['','All']].map(([v,l])=>[v,l,v===''?conf.length:counts[v],F.deliv===v,()=>set('deliv')(v)]);

  return <div className="adm">
    <header className="bar1"><h1>ബിരിയാണി ചലഞ്ച്</h1>
      <div><button className="g" onClick={load}>⟳</button><button className="g" onClick={exportCsv} disabled={!rows}>CSV</button><button className="g" onClick={out}>Sign out</button></div></header>
    <nav className="tabs"><button className={view==='orders'?'on':''} onClick={()=>setView('orders')}>📋 Orders</button>
      <button className={view==='delivery'?'on':''} onClick={()=>setView('delivery')}>🚚 Delivery</button></nav>
    <section className="stats">{stats.map(([v,l])=><div key={l} className="stat"><b>{v}</b><span>{l}</span></div>)}</section>
    <div className="fbar">
      <input value={F.q} onChange={e=>set('q')(e.target.value)} placeholder="🔍 Search name, place, phone" aria-label="Search"/>
      <button className="g" onClick={()=>setMore(!more)}>Filters {more?'▴':'▾'}</button></div>
    <div className="fchips">{chips.map(([v,l,n,on,fn])=><button key={l} className={on?'on':''} onClick={fn}>{l} <i>{n}</i></button>)}</div>
    {more && <div className="fmore">
      <select value={F.taker} onChange={e=>set('taker')(e.target.value)} aria-label="Taken by"><option value="">All takers</option>{takers.map(n=><option key={n}>{n}</option>)}</select>
      <select value={F.pay} onChange={e=>set('pay')(e.target.value)} aria-label="Payment"><option value="">UPI + Cash</option><option>UPI</option><option>Cash</option></select>
      <select value={F.sort} onChange={e=>set('sort')(e.target.value)} aria-label="Sort"><option value="time">Sort: Time</option><option value="name">Name</option><option value="place">Place</option><option value="count">Count</option><option value="takenBy">Taken by</option><option value="payment">Payment</option><option value="status">Status</option></select>
      <button className="g" onClick={()=>setAsc(!asc)}>{asc?'↑ Asc':'↓ Desc'}</button>
      <select value={F.group} onChange={e=>set('group')(e.target.value)} aria-label="Group"><option value="takenBy">Group: Taken by</option><option value="place">Group: Place</option><option value="">No grouping</option></select></div>}

    {rows===null ? <div className="skel">{[1,2,3].map(i=><div key={i}/>)}</div> :
     !groups.length ? <p className="center">No orders found.</p> :
     groups.map(([k,items])=>{
      const a = items.filter(r=>r.status!=='Cancelled'), sum = p=>a.filter(r=>r.payment===p).reduce((s,r)=>s+r.count*P,0), closed = shut[k];
      return <section key={k||'all'}>
        {F.group && <button className="gh" onClick={()=>setShut({...shut,[k]:!closed})} aria-expanded={!closed}>
          <b>{closed?'▸':'▾'} {k}</b>
          <span>{view==='orders'
            ? `${a.length} orders · ${a.reduce((s,r)=>s+r.count,0)} biryani · ${money(a.reduce((s,r)=>s+r.count*P,0))} (Cash ${money(sum('Cash'))} / UPI ${money(sum('UPI'))})`
            : `${items.filter(r=>r.delivery!=='Delivered').length} to deliver · ${items.filter(r=>r.delivery==='Delivered').length} delivered`}</span></button>}
        {!closed && items.map(r=><Card key={r.id} r={r} view={view} act={act}/>)}
      </section>;})}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}

export default function Admin() {
  const [tok,setTok] = useState(()=>sessionStorage.getItem('t'));
  useEffect(()=>{ const m=document.createElement('meta'); m.name='robots'; m.content='noindex,nofollow'; document.head.append(m); document.title='Admin – Biryani Challenge'; },[]);
  return tok ? <Dash tok={tok} out={()=>{sessionStorage.removeItem('t');setTok(null)}}/>
    : <div className="wrap"><Login done={t=>{sessionStorage.setItem('t',t);setTok(t)}}/></div>;
}
