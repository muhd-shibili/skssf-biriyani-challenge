import {useState,useMemo,useEffect,useCallback,useRef} from 'react';
import {post,money,fmtShort,normRow,mlDates} from './api';
import Select from './Select';
import {useCount,hue} from './hooks';
const C = window.CONFIG, P = C.PRICE;

function Stat({v,label,cur}) { const n = useCount(v); return <div className="stat"><b>{cur?money(n):n}</b><span>{label}</span></div>; }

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

function Card({r,view,i,out,fl,on}) {
  const ph = r.contact.replace(/\D/g,'');
  const when = r.date ? fmtShort(r.date) : 'the delivery date';
  const msg = view==='delivery'
    ? `Hello ${r.name}, your Biryani Challenge order #${r.id} (${r.count} biryani) is out for delivery. – SKSSF Hajiroad`
    : `Hello ${r.name}, your Biryani Challenge order #${r.id} (${r.count} × ₹${P} = ₹${r.count*P}) for ${when} is confirmed. Thank you! – SKSSF Hajiroad`;
  return <article className={'o'+(r.status==='Cancelled'?' dim':'')+(out?' out':'')+(fl?' fl':'')} style={{'--i':Math.min(i,10)}}>
    <div className="oh"><div><h3>{r.name}</h3><small>{r.place} · {r.contact}</small>{r.address && <small className="addr">📍 {r.address}</small>}</div>
      <div className="cnt">{r.count}<small>{money(r.count*P)}</small></div></div>
    <div className="tags"><Chip c={r.status}>{r.status}</Chip><Chip c={r.payment}>{r.payment}</Chip><Chip c="who">{r.takenBy}</Chip>{r.date && <Chip c="dt">📅 {fmtShort(r.date)}</Chip>}
      {r.delivery==='Delivered' && <Chip c="Delivered">Delivered</Chip>}
      <small className="mut">#{r.id}{r.time ? ' · '+new Date(r.time).toLocaleString() : ''}</small></div>
    <div className="acts">
      <a href={'tel:+91'+ph}>📞 Call</a>
      <a href={`https://wa.me/91${ph}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>
      {view==='delivery' ? (r.delivery==='Delivered'
        ? <button className="g" onClick={()=>on.deliver(r,false)}>Undo</button>
        : <button className="p" onClick={()=>on.deliver(r,true)}>🚚 Mark delivered</button>)
      : <>
        {r.status!=='Confirmed' && <button className="p" onClick={()=>on.status(r,'Confirmed')}>✔ Confirm</button>}
        {r.status!=='Pending' && <button onClick={()=>on.status(r,'Pending')}>Pending</button>}
        {r.status!=='Cancelled' && <button className="g" onClick={()=>on.status(r,'Cancelled')}>Cancel</button>}
        <button className="g" onClick={()=>on.del(r)}>Delete</button></>}
    </div>
  </article>;
}

function Pane({view,rows,act,show,people,allDates}) {
  const isO = view==='orders';
  const [q,setQ] = useState(''), [chip,setChip] = useState(isO?'':'Not Delivered'), [mode,setMode] = useState('all');
  const [taker,setTaker] = useState(''), [place,setPlace] = useState(''), [dt,setDt] = useState(''), [pay,setPay] = useState(''), [sk,setSk] = useState('time'), [asc,setAsc] = useState(false);
  const [more,setMore] = useState(false), [shut,setShut] = useState({}), [gone,setGone] = useState({}), [fl,setFl] = useState(null);
  const base = useMemo(()=>isO?rows:rows.filter(r=>r.status==='Confirmed'),[rows,isO]);
  const key = r => isO?r.status:r.delivery;
  const chips = isO ? [['','All'],['Pending','Pending'],['Confirmed','Confirmed'],['Cancelled','Cancelled']] : [['Not Delivered','To deliver'],['Delivered','Delivered'],['','All']];
  const takers = useMemo(()=>[...new Set((people.length?people:C.COLLECTORS).concat(rows.map(r=>r.takenBy)))].sort(),[rows,people]);

  const places = useMemo(()=>{ const m = new Map(); rows.forEach(r=>{const k=r.place.trim().toLowerCase(); if (k&&!m.has(k)) m.set(k,r.place.trim());}); return [...m.entries()].sort((a,b)=>a[1].localeCompare(b[1])); },[rows]);
  const dates = useMemo(()=>[...new Set([...allDates,...rows.map(r=>r.date)].filter(Boolean))].sort(),[rows,allDates]);
  const list = useMemo(()=>{
    const v = base.filter(r=>(!chip||key(r)===chip)&&(!taker||r.takenBy===taker)&&(!pay||r.payment===pay)&&(!place||r.place.trim().toLowerCase()===place)&&(!dt||r.date===dt)&&
      (!q||(r.name+r.place+r.address+r.date+r.contact+r.id+r.takenBy).toLowerCase().includes(q.toLowerCase())));
    v.sort((a,b)=>sk==='count'?a.count-b.count:String(a[sk]).localeCompare(String(b[sk]),undefined,{numeric:true}));
    return asc?v:v.reverse();
  },[base,chip,taker,pay,place,dt,q,sk,asc]);
  const groups = useMemo(()=>{
    if (mode==='all') return [['',list]];
    const m = new Map(); list.forEach(r=>{ const lbl = mode==='place' ? r.place.trim().replace(/\s+/g,' ') : r.takenBy, k = lbl.toLowerCase();
      (m.get(k)||m.set(k,[lbl,[]]).get(k))[1].push(r); });
    return [...m.values()].sort((a,b)=>a[0].localeCompare(b[0]));
  },[list,mode]);

  const run = (r,fn,leave) => {
    if (leave) { setGone(g=>({...g,[r.id]:1})); setTimeout(()=>{ fn(); setGone(g=>{const n={...g};delete n[r.id];return n}); },300); }
    else { fn(); setFl(r.id); setTimeout(()=>setFl(null),800); }
  };
  const on = {
    status:(r,s)=>run(r,()=>act.status(r,s),chip!==''&&chip!==s),
    deliver:(r,d)=>run(r,()=>act.deliver(r,d),chip!==''&&chip!==(d?'Delivered':'Not Delivered')),
    del:r=>{ if (confirm(`Delete order #${r.id} permanently?`)) run(r,()=>act.del(r),true); }
  };

  const conf = base.filter(r=>r.status==='Confirmed'), toDel = conf.filter(r=>r.delivery!=='Delivered');
  const stats = isO
    ? [[rows.length,'Orders'],[conf.length,'Confirmed'],[rows.filter(r=>r.status!=='Cancelled').reduce((s,r)=>s+r.count*P,0),'Amount',1]]
    : [[toDel.length,'To deliver'],[toDel.reduce((s,r)=>s+r.count,0),'Biryani to deliver'],[conf.length-toDel.length,'Delivered']];

  return <section className={'pane '+view+(show?' show':'')}>
    <header className="ph"><h2>{isO?'📋 Orders':'🚚 Delivery'}</h2><span className="bdg" key={list.length}>{list.length}</span></header>
    <div className="pb">
      <div className="stats">{stats.map(([v,l,c])=><Stat key={l} v={v} label={l} cur={c}/>)}</div>
      <div className="tools">
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="🔍 Search name, place, phone" aria-label="Search"/>
        <button className="g" onClick={()=>setMore(!more)} aria-expanded={more} aria-label="More filters">⚙ <span className={'car'+(more?' up':'')}>▾</span></button>
      </div>
      <div className="segm" data-v={mode} role="group" aria-label="View mode"><i/>
        <button className={mode==='all'?'on':''} onClick={()=>setMode('all')}>All orders</button>
        <button className={mode==='person'?'on':''} onClick={()=>setMode('person')}>👥 By person</button>
        <button className={mode==='place'?'on':''} onClick={()=>setMode('place')}>📍 By place</button></div>
      <div className="chips">{chips.map(([v,l])=><button key={l} className={chip===v?'on':''} onClick={()=>setChip(v)}>{l} <i>{base.filter(r=>!v||key(r)===v).length}</i></button>)}</div>
      {more && <div className="mi">
        <Select label="Taken by" value={taker} onChange={setTaker} options={[{value:'',label:'All takers'},...takers]} />
        <Select label="Place" value={place} onChange={setPlace} options={[{value:'',label:'All places'},...places.map(([k,l])=>({value:k,label:l}))]} />
        <Select label="Date" value={dt} onChange={setDt} options={[{value:'',label:'All dates'},...dates.map(d=>({value:d,label:fmtShort(d)}))]} />
        <Select label="Payment" value={pay} onChange={setPay} options={[{value:'',label:'UPI + Cash'},'UPI','Cash']} />
        <Select label="Sort" value={sk} onChange={setSk} options={[{value:'time',label:'Sort: Time'},{value:'date',label:'Sort: Delivery date'},{value:'place',label:'Sort: Place'},{value:'name',label:'Sort: Name'},{value:'count',label:'Sort: Count'},{value:'takenBy',label:'Sort: Taken by'},{value:'payment',label:'Sort: Payment'},{value:'status',label:'Sort: Status'}]} />
        <button className="g" onClick={()=>setAsc(!asc)}>{asc?'↑ Ascending':'↓ Descending'}</button></div>}
      <div className="plist">
        {!list.length && <p className="center">No orders here.</p>}
        {groups.map(([k,items])=>{
          const body = items.map((r,i)=><Card key={r.id} r={r} view={view} i={i} out={gone[r.id]} fl={fl===r.id} on={on}/>);
          if (mode==='all') return body;
          const a = items.filter(r=>r.status!=='Cancelled'), s = p=>a.filter(r=>r.payment===p).reduce((t,r)=>t+r.count*P,0), closed = shut[k];
          return <div className="grp" key={k}>
            <button className="gh" onClick={()=>setShut({...shut,[k]:!closed})} aria-expanded={!closed}>
              <span className="av" style={{background:`hsl(${hue(k)} 60% 42%)`}}>{k.slice(0,1).toUpperCase()}</span>
              <span className="gn"><b>{k}</b><small>{isO
                ? `${a.length} order${a.length===1?'':'s'} · ${a.reduce((t,r)=>t+r.count,0)} biryani · ${money(a.reduce((t,r)=>t+r.count*P,0))} · Cash ${money(s('Cash'))} / UPI ${money(s('UPI'))}`
                : `${items.filter(r=>r.delivery!=='Delivered').length} to deliver · ${items.filter(r=>r.delivery==='Delivered').length} delivered`}</small></span>
              <span className={'car'+(closed?'':' up')}>▾</span></button>
            {!closed && <div className="gb">{body}</div>}</div>;
        })}
      </div>
    </div>
  </section>;
}

function People({show,people,rows,onAdd,onDel}) {
  const [name,setName] = useState(''), [busy,setBusy] = useState(false);
  const stat = p => { const a = rows.filter(r=>r.takenBy.toLowerCase()===p.toLowerCase()&&r.status!=='Cancelled'); return [a.length,a.reduce((s,r)=>s+r.count,0)]; };
  const link = location.href.split('#')[0].replace(/admin(\.html)?\/?$/i,'') + '#leaderboard';
  const add = async e => { e.preventDefault(); if (!name.trim()) return; setBusy(true); if (await onAdd(name.trim())) setName(''); setBusy(false); };
  return <section className={'pane people'+(show?' show':'')}>
    <header className="ph"><h2>👥 People</h2><span className="bdg" key={people.length}>{people.length}</span></header>
    <div className="pb">
      <p className="note">People added here appear in the order form's “Taken by” list.</p>
      <form className="padd" onSubmit={add}><input value={name} onChange={e=>setName(e.target.value)} placeholder="Add a person's name" maxLength={40} aria-label="Name"/>
        <button className="btn sm" disabled={busy||!name.trim()}>{busy?'…':'+ Add'}</button></form>
      {!people.length && <p className="center">No people added yet. The order form is using the names in config.js until you add someone here.</p>}
      {people.map((p,i)=>{ const [o,b] = stat(p); return <div className="prow" key={p} style={{'--i':Math.min(i,10)}}>
        <span className="av" style={{background:`hsl(${hue(p)} 60% 42%)`}}>{p.slice(0,1).toUpperCase()}</span>
        <div className="gn"><b>{p}</b><small>{o} order{o===1?'':'s'} · {b} biryani</small></div>
        <button className="g" onClick={()=>onDel(p)}>Remove</button></div>; })}
      <div className="share"><a href="#leaderboard" target="_blank" rel="noopener noreferrer">🏆 Open leaderboard</a>
        <button className="g" onClick={()=>navigator.clipboard?.writeText(link).then(()=>alert('Link copied'))}>Copy public link</button></div>
    </div>
  </section>;
}

function Dash({tok,out}) {
  const [people,setPeople] = useState([]), [allDates,setAllDates] = useState([]), [rows,setRows] = useState(null), [view,setView] = useState('orders'), [toast,setToast] = useState('');
  const flash = m => { setToast(m); setTimeout(()=>setToast(''),2600); };
  const call = useCallback(async d => {
    const j = await post({...d,token:tok});
    if (j.error==='auth') { out(); throw new Error('Session expired'); }
    if (j.error==='bad request') throw new Error('Backend is outdated – paste the latest Code.gs and deploy a New version');
    return j;
  },[tok]);
  const load = useCallback(async () => {
    try {
      const j = await call({action:'list'});
      if (!j.ok || !Array.isArray(j.rows)) throw new Error(j.detail || j.error || 'Orders could not be loaded');
      setRows(j.rows.map(normRow));
    } catch (e) { flash(e.message); setRows(r=>r||[]); }
    try {
      const m = await call({action:'meta'});
      if (!m.ok || !Array.isArray(m.people)) throw new Error('Backend is outdated – paste the latest Code.gs and deploy a New version');
      setPeople(m.people); setAllDates(Array.isArray(m.dates)?m.dates:[]);
    } catch (e) { flash(e.message); }
  },[call]);
  useEffect(()=>{load()},[load]);
  const patch = async (r,p,req) => {
    const prev = rows; setRows(rs=>rs.map(x=>x.id===r.id?{...x,...p}:x));
    try { const j = await call(req); if (!j.ok) throw new Error(j.error); } catch (e) { setRows(prev); flash(e.message || 'Failed'); }
  };
  const act = {
    status:(r,s)=>patch(r,{status:s,...(s==='Cancelled'?{delivery:'Not Delivered'}:{})},{action:'status',id:r.id,status:s}),
    deliver:(r,d)=>patch(r,{delivery:d?'Delivered':'Not Delivered'},{action:'delivery',id:r.id,delivered:d}),
    del:async r=>{ const prev = rows; setRows(rs=>rs.filter(x=>x.id!==r.id));
      try { const j = await call({action:'delete',id:r.id}); if (!j.ok) throw new Error(j.error); } catch (e) { setRows(prev); flash(e.message); } }
  };
  const addP = async name => { try { const j = await call({action:'addCollector',name}); if (!j.ok || !Array.isArray(j.people)) { flash(j.detail||j.error||'Could not add – backend is outdated'); return false; } setPeople(j.people); flash('Added '+name); return true; } catch (e) { flash(e.message); return false; } };
  const delP = async name => { if (!confirm(`Remove ${name} from the list? Their past orders stay.`)) return;
    try { const j = await call({action:'removeCollector',name}); if (j.ok && Array.isArray(j.people)) setPeople(j.people); else flash(j.detail||j.error||'Failed'); } catch (e) { flash(e.message); } };
  const exportCsv = () => {
    const h = ['id','time','name','place','contact','count','amount','status','takenBy','payment','delivery','address','date'];
    const q = s => '"'+String(s).replace(/"/g,'""')+'"';
    const t = [h.join(',')].concat(rows.map(r=>h.map(k=>q(r[k])).join(','))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff'+t],{type:'text/csv'})); a.download = 'biryani-orders.csv'; a.click();
  };
  const nDel = (rows||[]).filter(r=>r.status==='Confirmed'&&r.delivery!=='Delivered').length;
  return <div className="adm">
    <header className="hero">
      <div className="tb"><span className="pill">● Admin · SKSSF ഹാജിറോഡ്</span>
        <div><button className="g" onClick={load} aria-label="Refresh">⟳ Refresh</button><button className="g" onClick={exportCsv} disabled={!rows}>⬇ CSV</button><button className="g" onClick={out}>Sign out</button></div></div>
      <h1 className="title ttl">ബിരിയാണി ചലഞ്ച്</h1>
      <div className="dline">{allDates.length>0 && <span>{mlDates(allDates).line} · {mlDates(allDates).wd}</span>}<span>₹{P} / biryani</span></div>
    </header>
    <nav className="seg" data-v={view}><i/>
      <button className={view==='orders'?'on':''} onClick={()=>setView('orders')}>📋 Orders <em>{rows?rows.length:'–'}</em></button>
      <button className={view==='delivery'?'on':''} onClick={()=>setView('delivery')}>🚚 Delivery <em>{rows?nDel:'–'}</em></button>
      <button className={view==='people'?'on':''} onClick={()=>setView('people')}>👥 People <em>{people.length}</em></button></nav>
    {rows===null ? <div className="skel">{[1,2,3].map(i=><div key={i}/>)}</div> :
      <div className="panes"><Pane view="orders" rows={rows} act={act} people={people} allDates={allDates} show={view==='orders'}/><Pane view="delivery" rows={rows} act={act} people={people} allDates={allDates} show={view==='delivery'}/>
        <People show={view==='people'} people={people} rows={rows} onAdd={addP} onDel={delP}/></div>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}

export default function Admin() {
  const [tok,setTok] = useState(()=>sessionStorage.getItem('t'));
  useEffect(()=>{ const m=document.createElement('meta'); m.name='robots'; m.content='noindex,nofollow'; document.head.append(m); document.title='Admin – Biryani Challenge'; },[]);
  return tok ? <Dash tok={tok} out={()=>{sessionStorage.removeItem('t');setTok(null)}}/>
    : <div className="wrap"><Login done={t=>{sessionStorage.setItem('t',t);setTok(t)}}/></div>;
}