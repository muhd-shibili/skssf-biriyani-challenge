export const post = async d => {
  const r = await fetch(window.CONFIG.API_URL, { method: 'POST', body: JSON.stringify(d) });
  return r.json();
};
export const money = n => '₹' + Number(n).toLocaleString('en-IN');
export const fmtDate = s => s ? new Date(s + 'T00:00:00').toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short', year:'numeric'}) : '';
export const fmtShort = s => s ? new Date(s + 'T00:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'short'}) : '';