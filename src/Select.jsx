import {useState,useRef,useEffect} from 'react';

export default function Select({value,onChange,options,placeholder='Select…',label,invalid}) {
  const opts = options.map(o => typeof o === 'string' ? {value:o,label:o} : o);
  const [open,setOpen] = useState(false), [hi,setHi] = useState(-1);
  const root = useRef(), list = useRef();
  const cur = opts.find(o => o.value === value);
  const idx = () => Math.max(0, opts.findIndex(o => o.value === value));

  useEffect(() => {
    if (!open) return;
    const h = e => { if (!root.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, [open]);
  useEffect(() => { if (open && hi >= 0) list.current?.children[hi]?.scrollIntoView?.({block:'nearest'}); }, [hi,open]);

  const pick = o => { onChange(o.value); setOpen(false); };
  const toggle = () => { setOpen(!open); setHi(idx()); };
  const key = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setOpen(true); setHi(idx()); return; }
      setHi(h => (h + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length);
    } else if ((e.key === 'Enter' || e.key === ' ') && open && hi >= 0) { e.preventDefault(); pick(opts[hi]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return <div className={'sel'+(open?' open':'')+(invalid?' bad':'')} ref={root}>
    <button type="button" className="selb" aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={toggle} onKeyDown={key}>
      <span className={cur?'':'sph'}>{cur?cur.label:placeholder}</span><i className="car">▾</i></button>
    {open && <ul className="sell" role="listbox" ref={list}>
      {opts.map((o,i) => <li key={o.value} role="option" aria-selected={o.value===value} className={(o.value===value?'on ':'')+(i===hi?'hi':'')}
        style={{'--i':Math.min(i,8)}} onPointerEnter={()=>setHi(i)} onClick={()=>pick(o)}>{o.label}{o.value===value && <b>✓</b>}</li>)}
    </ul>}
  </div>;
}