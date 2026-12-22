import {useState,useEffect} from 'react';
import {post,money} from './api';
import Select from './Select';
const C = window.CONFIG;

// Accept whatever shape the backend sends and normalize to plain strings.
// Handles: ['Shabeel']  |  [{name:'Shabeel'}]  |  [{value:'Shabeel'}]  |  [['Shabeel']]
const normColl = rows => (rows || [])
  .map(x => Array.isArray(x) ? x[0] : x)
  .map(x => typeof x === 'string' ? x : (x && (x.name ?? x.value)) ?? '')
  .map(s => String(s).trim())
  .filter(Boolean);

function Field({label,err,plain,children}) {
  const W = plain ? 'div' : 'label';
  return <div className={'field' + (err ? ' bad' : '')}><W>{plain && <span className="lbl">{label}</span>}{!plain && label}{children}</W>{err && <small className="e" role="alert">{err}</small>}</div>;
}

export default function Order() {
  const [f,setF] = useState({name:'',place:'',address:'',contact:'',count:1,takenBy:'',payment:'',website:''});
  const [errs,setErrs] = useState({}), [busy,setBusy] = useState(false), [fail,setFail] = useState(''), [done,setDone] = useState(null);
  const [collectors,setCollectors] = useState(C.COLLECTORS || []);
  const set = k => e => setF({...f,[k]:e.target.value});
  const count = parseInt(f.count) || 0;
  const step = n => setF({...f,count:Math.min(C.MAX_COUNT,Math.max(1,count+n))});

  // Live list of order-takers managed by admin (falls back to CONFIG.COLLECTORS)
  useEffect(() => {
    post({action:'collectors'})
      .then(j => { if (j.ok && j.rows && j.rows.length) setCollectors(normColl(j.rows)); })
      .catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault(); setFail('');
    // Normalize takenBy: Select passes a plain string, but guard against
    // object values ({value:'..'} / {name:'..'}) so it is NEVER dropped
    // from the request body.
    const tb = (typeof f.takenBy === 'object' && f.takenBy !== null)
      ? (f.takenBy.value ?? f.takenBy.name ?? '')
      : f.takenBy;
    const d = {...f,
      name:f.name.trim(), place:f.place.trim(), address:f.address.trim(),
      takenBy:String(tb || '').trim(),
      count,
      contact:f.contact.replace(/[\s-]/g,'').replace(/^(\+91|91|0)(?=\d{10}$)/,''),
      action:'order'};
    console.log('sending order payload:', d);   // debug: verify takenBy is present
    const x = {};
    if (d.name.length < 2) x.name = 'പേര് നൽകുക · Enter your name';
    if (d.place.length < 2) x.place = 'സ്ഥലം നൽകുക · Enter your place';
    if (!/^[6-9]\d{9}$/.test(d.contact)) x.contact = '10 അക്ക നമ്പർ നൽകുക · Enter a valid 10-digit number';
    if (!(count >= 1 && count <= C.MAX_COUNT)) x.count = `1–${C.MAX_COUNT}`;
    if (!d.takenBy) x.takenBy = 'ഓർഡർ എടുത്തയാളെ തിരഞ്ഞെടുക്കുക · Select who took the order';
    if (!d.payment) x.payment = 'UPI അല്ലെങ്കിൽ Cash തിരഞ്ഞെടുക്കുക · Choose one';
    setErrs(x); if (Object.keys(x).length) return;
    setBusy(true);
    try {
      const j = await post(d);
      if (!j.ok) throw new Error(j.error || 'Order failed');
      setDone({id:j.id,count,payment:d.payment}); scrollTo(0,0);
    } catch (er) {
      setFail(er.message && er.message.length < 120 && er.message !== 'Failed to fetch' ? er.error || er.message : 'Could not send. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  return <>
    <main className="wrap">
      <p className="tag">സേവന ഖിസ്സകളൊരുക്കാൻ<br/>സ്നേഹത്തിൻ കരുതലേകാം</p>
      <h1 className="title">ബിരിയാണി<br/>ചലഞ്ച്</h1>
      <div className="meta">
        <div className="date">2026 ഡിസംബർ 23<small>ബുധൻ</small></div>
        <div className="burst"><div><b>{C.PRICE}</b><br/>രൂപ</div></div>
      </div>

      {done ? <section className="card ok">
        <div className="tick">✓</div><h2>ഓർഡർ ലഭിച്ചു!</h2><p>Order received</p>
        <div className="oid">#{done.id}</div>
        <p className="sum">{done.count} × {money(C.PRICE)} = <b>{money(done.count*C.PRICE)}</b> · {done.payment}</p>
        <p>ഞങ്ങൾ താങ്കളെ വിളിച്ച് സ്ഥിരീകരിക്കും.<br/>We will call you to confirm.</p>
        <button className="btn" onClick={()=>location.reload()}>മറ്റൊരു ഓർഡർ · New order</button>
      </section> :
      <form className="card" onSubmit={submit} noValidate autoComplete="off">
        <Field label="പേര് · Name" err={errs.name}><input value={f.name} onChange={set('name')} maxLength={60} autoComplete="name"/></Field>
        <Field label="സ്ഥലം · Place" err={errs.place}><input value={f.place} onChange={set('place')} maxLength={60}/></Field>
        <Field label="വിലാസം · Address (optional)" err={errs.address}><textarea value={f.address} onChange={set('address')} maxLength={200} rows={2} placeholder="House name, landmark, area"/></Field>
        <Field label="ഫോൺ · Contact" err={errs.contact}><input value={f.contact} onChange={set('contact')} type="tel" inputMode="numeric" maxLength={14} placeholder="10 digit mobile" autoComplete="tel"/></Field>
        <Field plain label="എണ്ണം · Count" err={errs.count}>
          <div className="stepper">
            <button type="button" onClick={()=>step(-1)} aria-label="Decrease">−</button>
            <input value={f.count} onChange={set('count')} type="number" inputMode="numeric" min="1"/>
            <button type="button" onClick={()=>step(1)} aria-label="Increase">+</button>
          </div>
        </Field>
        {/* <Field plain label="ഓർഡർ എടുത്തത് · Taken by" err={errs.takenBy}>
          <Select label="Taken by" value={f.takenBy} onChange={v=>setF({...f,takenBy:v})} options={collectors} placeholder="Select who took the order" invalid={!!errs.takenBy}/>
        </Field> */}
        <Field plain label="പേയ്മെന്റ് · Payment" err={errs.payment}>
          <div className="pay">{['UPI','Cash'].map(p=>
            <label key={p} className={f.payment===p?'on':''}><input type="radio" name="pay" checked={f.payment===p} onChange={()=>setF({...f,payment:p})}/>{p==='UPI'?'📱 UPI':'💵 Cash'}</label>)}</div>
        </Field>
        <input className="hp" tabIndex={-1} aria-hidden="true" autoComplete="off" value={f.website} onChange={set('website')}/>
        <div className="total"><span>ആകെ · Total</span><b>{money(count>0?count*C.PRICE:0)}</b></div>
        {fail && <div className="err" role="alert">{fail}</div>}
        <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'ഓർഡർ ചെയ്യുക · Place order'}</button>
      </form>}
      <p className="center" style={{marginTop:12}}><a href="#leaderboard">🏆 ആരാണ് മുന്നിൽ? · Leaderboard</a></p>
    </main>
    <footer>SKSSF ഹാജിറോഡ് ശാഖ<br/><a href="tel:+918301962235">83019 62235</a> · <a href="tel:+918590613541">85906 13541</a></footer>
  </>;
}