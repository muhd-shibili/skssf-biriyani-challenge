import {useState,useEffect,useRef} from 'react';
export function useCount(n) {
  const [v,setV] = useState(n), ref = useRef(n);
  useEffect(()=>{
    const from = ref.current;
    if (from===n) return;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) { ref.current=n; setV(n); return; }
    const t0 = performance.now(); let id;
    const step = t => { const k = Math.min(1,(t-t0)/600); setV(Math.round(from+(n-from)*(1-Math.pow(1-k,3))));
      if (k<1) id = requestAnimationFrame(step); else ref.current = n; };
    id = requestAnimationFrame(step); return ()=>cancelAnimationFrame(id);
  },[n]);
  return v;
}
export const hue = s => [...String(s)].reduce((a,c)=>a+c.charCodeAt(0),0)*37%360;
