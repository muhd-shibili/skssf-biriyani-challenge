export const post = async d => {
  const url = window.CONFIG?.API_URL;
  if (!url) throw new Error('API_URL is missing in config.js.');

  const payload = { ...d };
  delete payload.takenBy;

  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  const t = await r.text();
  try {
    return JSON.parse(t);
  } catch {
    throw new Error('Backend sent an invalid reply. Check the Web app URL in config.js and that access is set to "Anyone".');
  }
};

export const money = n => '₹' + Number(n).toLocaleString('en-IN');
export const fmtDate = s => s ? new Date(s + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const fmtShort = s => s ? new Date(s + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';

// Makes every order row safe to render, whatever the backend sends
export const normRow = r => ({
  id: String(r.id ?? ''),
  time: r.time || '',
  name: String(r.name ?? ''),
  place: String(r.place ?? ''),
  contact: String(r.contact ?? ''),
  count: Number(r.count) || 0,
  amount: Number(r.amount) || 0,
  status: r.status || 'Pending',
  payment: String(r.payment || '-'),
  delivery: r.delivery || 'Not Delivered',
  deliveredAt: r.deliveredAt || '',
  address: String(r.address ?? ''),
  date: String(r.date ?? '')
});

const ML = ['ജനുവരി', 'ഫെബ്രുവരി', 'മാർച്ച്', 'ഏപ്രിൽ', 'മേയ്', 'ജൂൺ', 'ജൂലൈ', 'ഓഗസ്റ്റ്', 'സെപ്റ്റംബർ', 'ഒക്ടോബർ', 'നവംബർ', 'ഡിസംബർ'];
const WD = ['ഞായർ', 'തിങ്കൾ', 'ചൊവ്വ', 'ബുധൻ', 'വ്യാഴം', 'വെള്ളി', 'ശനി'];

// "2026 ഡിസംബർ 23 & 24" + "ബുധൻ & വ്യാഴം" from a list of yyyy-mm-dd dates
export function mlDates(list) {
  const p = (list || []).map(s => {
    const [y, m, d] = s.split('-').map(Number);
    return { y, m, d, w: new Date(y, m - 1, d).getDay() };
  });
  if (!p.length) return { line: '', wd: '' };
  const f = p[0], same = p.every(x => x.y === f.y && x.m === f.m);
  return {
    line: same ? `${f.y} ${ML[f.m - 1]} ${p.map(x => x.d).join(' & ')}` : p.map(x => `${ML[x.m - 1]} ${x.d}`).join(' & '),
    wd: p.map(x => WD[x.w]).join(' & ')
  };
}