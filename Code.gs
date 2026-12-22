/**
 * Biryani Challenge – Google Sheets backend (Apps Script Web App)
 * 1) Run setup() once.  2) Project Settings > Script properties > add ADMIN_PASSWORD.
 * 3) Deploy > New deployment (or Manage deployments > Edit > New version) > Web app > Execute as: Me, Access: Anyone.
 */
const SHEET = 'Orders', PRICE = 120, MAX_COUNT = 200;
const HEAD = ['ID', 'Time', 'Name', 'Place', 'Contact', 'Count', 'Amount', 'Status', 'Taken By', 'Payment', 'Delivery', 'Delivered At', 'Address', 'Delivery Date', 'Category'];
const DATE_MIN = '2026-12-23', DATE_MAX = '2026-12-31';   // allowed delivery dates (keep in sync with config.js)
const STATUSES = ['Pending', 'Confirmed', 'Cancelled'];
const CATEGORIES = ['IFC', 'Other'];

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#FFC20E');
  sh.getRange('E:E').setNumberFormat('@');
  sh.getRange('N:N').setNumberFormat('@');          // keep dates as plain text yyyy-mm-dd
  sh.setFrozenRows(1);
  collectorsSheet();
}

function collectorsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Collectors');
  if (!sh) { sh = ss.insertSheet('Collectors'); sh.getRange(1, 1, 1, 2).setValues([['Name', 'Added']]).setFontWeight('bold').setBackground('#FFC20E'); }
  return sh;
}
function getCollectors() {
  const cache = CacheService.getScriptCache(), hit = cache.get('col');
  if (hit) return JSON.parse(hit);
  const sh = collectorsSheet(), n = sh.getLastRow() - 1;
  const list = n > 0 ? sh.getRange(2, 1, n, 1).getValues().map(r => String(r[0])).filter(Boolean) : [];
  cache.put('col', JSON.stringify(list), 300);
  return list;
}
function addCollector(name) {
  name = safe(String(name || '').replace(/\s+/g, ' ')).slice(0, 40);
  if (name.length < 2) return { ok: false, error: 'Enter a name' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    CacheService.getScriptCache().remove('col');
    if (getCollectors().some(p => p.toLowerCase() === name.toLowerCase())) return { ok: false, error: 'Already added' };
    collectorsSheet().appendRow([name, new Date()]);
    CacheService.getScriptCache().remove('col');
    return { ok: true, people: getCollectors() };
  } finally { lock.release(); }
}
function removeCollector(name) {
  const sh = collectorsSheet(), n = sh.getLastRow() - 1;
  if (n < 1) return { ok: false, error: 'Not found' };
  const i = sh.getRange(2, 1, n, 1).getValues().map(r => String(r[0]).toLowerCase()).indexOf(String(name).toLowerCase());
  if (i < 0) return { ok: false, error: 'Not found' };
  sh.deleteRow(i + 2); CacheService.getScriptCache().remove('col');
  return { ok: true, people: getCollectors() };
}
function leaderboard() {
  const cache = CacheService.getScriptCache(), hit = cache.get('lb');
  if (hit) return JSON.parse(hit);
  const m = {};
  getCollectors().forEach(p => { m[p.toLowerCase()] = { name: p, orders: 0, biryani: 0 }; });
  const sh = sheet(), n = sh.getLastRow() - 1;
  if (n > 0) sh.getRange(2, 6, n, 4).getValues().forEach(r => {          // F count, G amount, H status, I takenBy
    const nm = String(r[3] || '').trim();
    if (r[2] === 'Cancelled' || !nm || nm === 'Unassigned') return;
    const k = nm.toLowerCase(); m[k] = m[k] || { name: nm, orders: 0, biryani: 0 };
    m[k].orders++; m[k].biryani += Number(r[0]) || 0;
  });
  const board = Object.keys(m).map(k => m[k]).sort((a, b) => b.orders - a.orders || b.biryani - a.biryani);
  cache.put('lb', JSON.stringify(board), 15);
  return board;
}

function doGet() { return out({ ok: true, service: 'biryani-challenge' }); }

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.action === 'order') return out(addOrder(d));
    if (d.action === 'login') return out(login(d.password));
    if (d.action === 'collectors') return out({ ok: true, people: getCollectors() });
    if (d.action === 'leaderboard') return out({ ok: true, board: leaderboard() });
    if (!validToken(d.token)) return out({ ok: false, error: 'auth' });
    if (d.action === 'list') return out({ ok: true, rows: listOrders() });
    if (d.action === 'meta') return out({ ok: true, dates: [DATE_MIN] });
    if (d.action === 'addCollector') return out(addCollector(d.name));
    if (d.action === 'removeCollector') return out(removeCollector(d.name));
    if (d.action === 'status') return out(setStatus(d.id, d.status));
    if (d.action === 'delivery') return out(setDelivery(d.id, d.delivered));
    if (d.action === 'delete') return out(deleteOrder(d.id));
    return out({ ok: false, error: 'bad request' });
  } catch (err) { console.error(String(err && err.stack || err)); return out({ ok: false, error: 'server error' }); }
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
const safe = s => { s = String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim(); return /^[=+\-@]/.test(s) ? "'" + s : s; };
const sheet = () => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET);

function addOrder(d) {
  if (d.website) return { ok: true, id: '0000' };                      // honeypot: bots
  const name = safe(d.name || ''), place = safe(d.place || '');
  const contact = String(d.contact || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  const address = safe(String(d.address || '').slice(0, 200));
  let takenBy = safe(d.takenBy || '');
  const payment = String(d.payment || '');
  const category = String(d.category || '');
  const count = parseInt(d.count, 10);
  const date = String(d.date || DATE_MIN);
  if (name.length < 2 || name.length > 60) return { ok: false, error: 'Invalid name' };
  if (place.length < 2 || place.length > 60) return { ok: false, error: 'Invalid place' };
  if (!/^[6-9]\d{9}$/.test(contact)) return { ok: false, error: 'Invalid phone number' };
  if (takenBy) {
    const people = getCollectors();
    const hit = people.find(p => p.toLowerCase() === takenBy.toLowerCase());
    if (hit) takenBy = hit;
  }
  if (['UPI', 'Cash'].indexOf(payment) < 0) return { ok: false, error: 'Choose UPI or Cash' };
  if (CATEGORIES.indexOf(category) < 0) return { ok: false, error: 'Choose IFC or Other' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date + 'T00:00:00Z')) || date < DATE_MIN || date > DATE_MAX) return { ok: false, error: 'Invalid delivery date' };
  if (!(count >= 1 && count <= MAX_COUNT)) return { ok: false, error: 'Invalid count' };
  const cache = CacheService.getScriptCache(), key = 'o_' + contact;
  if (cache.get(key)) return { ok: false, error: 'Please wait a few seconds before ordering again' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = sheet(), last = sh.getLastRow();
    if (last > 1) {                                                        // one order per phone number (cancelled orders don't count)
      const v = sh.getRange(2, 5, last - 1, 4).getValues();               // E contact, F count, G amount, H status
      for (let i = 0; i < v.length; i++)
        if (String(v[i][0]).replace(/\D/g, '').slice(-10) === contact && v[i][3] !== 'Cancelled') return { ok: false, error: 'DUPLICATE' };
    }
    const id = Math.max(1000, sh.getLastRow() > 1 ? Number(sh.getRange(sh.getLastRow(), 1).getValue()) : 1000) + 1;
    const row = sh.getLastRow() + 1;
    sh.appendRow([id, new Date(), name, place, contact, count, count * PRICE, 'Pending', takenBy, payment, 'Not Delivered', '', address, '', category]);
    sh.getRange(row, 14).setNumberFormat('@').setValue(date);
    try { cache.put(key, '1', 20); } catch (e) { console.error(String(e)); }
    return { ok: true, id: id };
  } finally { try { lock.release(); } catch (e) { console.error(String(e)); } }
}

function login(pw) {
  const cache = CacheService.getScriptCache();
  if (Number(cache.get('fails') || 0) >= 5) return { ok: false, error: 'Too many attempts. Try again in 15 minutes.' };
  const real = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (!real || String(pw) !== real) {
    cache.put('fails', String(Number(cache.get('fails') || 0) + 1), 900);
    return { ok: false, error: 'Wrong password' };
  }
  cache.remove('fails');
  const t = Utilities.getUuid() + Utilities.getUuid();
  cache.put('t_' + t, '1', 21600);                                      // 6 hours
  return { ok: true, token: t };
}
const validToken = t => !!t && !!CacheService.getScriptCache().get('t_' + t);

function listOrders() {
  const sh = sheet(), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const lastCol = Math.max(14, sh.getLastColumn());
  return sh.getRange(2, 1, n, lastCol).getValues().map(r => ({
    id: String(r[0]), time: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), name: r[2], place: r[3],
    contact: String(r[4]), count: Number(r[5]), amount: Number(r[6]), status: r[7],
    takenBy: r[8] || 'Unassigned', payment: r[9] || '-', delivery: r[10] || 'Not Delivered',
    deliveredAt: r[11] instanceof Date ? r[11].toISOString() : '', address: String(r[12] || ''),
    date: r[13] instanceof Date ? Utilities.formatDate(r[13], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(r[13] || ''),
    category: String(r[14] || '-')
  }));
}
function findRow(id) {
  const sh = sheet(), n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = sh.getRange(2, 1, n, 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(String(id)); return i < 0 ? 0 : i + 2;
}
function setStatus(id, status) {
  if (STATUSES.indexOf(status) < 0) return { ok: false, error: 'Bad status' };
  const row = findRow(id); if (!row) return { ok: false, error: 'Not found' };
  const sh = sheet(); sh.getRange(row, 8).setValue(status);
  if (status === 'Cancelled') sh.getRange(row, 11, 1, 2).setValues([['Not Delivered', '']]);
  return { ok: true };
}
function setDelivery(id, delivered) {
  const row = findRow(id); if (!row) return { ok: false, error: 'Not found' };
  const sh = sheet();
  if (sh.getRange(row, 8).getValue() === 'Cancelled') return { ok: false, error: 'Order is cancelled' };
  sh.getRange(row, 11, 1, 2).setValues([delivered ? ['Delivered', new Date()] : ['Not Delivered', '']]);
  return { ok: true };
}
function deleteOrder(id) {
  const row = findRow(id); if (!row) return { ok: false, error: 'Not found' };
  sheet().deleteRow(row); return { ok: true };
}
```[cite: 1]

### 2. `api.js`
Stops stripping `takenBy` and includes `category` in `normRow`.

```javascript
export const post = async d => {
  const url = window.CONFIG?.API_URL;
  if (!url) throw new Error('API_URL is missing in config.js.');

  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(d)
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
  takenBy: String(r.takenBy ?? ''),
  payment: String(r.payment || '-'),
  category: String(r.category || '-'),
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
```[cite: 4]

### 3. `Order.jsx`
Adds the `IFC` / `Other` radio group, validates it, sends `category` with the order, and fixes the error message check.

```jsx
import { useState } from 'react';
import { post, money } from './api';
const C = window.CONFIG;

function Field({ label, err, plain, children }) {
  const W = plain ? 'div' : 'label';
  return (
    <div className={'field' + (err ? ' bad' : '')}>
      <W>
        {plain && <span className="lbl">{label}</span>}
        {!plain && label}
        {children}
      </W>
      {err && <small className="e" role="alert">{err}</small>}
    </div>
  );
}

export default function Order() {
  const [f, setF] = useState({
    name: '',
    place: '',
    address: '',
    contact: '',
    count: 1,
    payment: '',
    category: '',
    website: ''
  });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');
  const [done, setDone] = useState(null);

  const set = k => e => setF({ ...f, [k]: e.target.value });
  const count = parseInt(f.count, 10) || 0;
  const step = n => setF({ ...f, count: Math.min(C.MAX_COUNT, Math.max(1, count + n)) });

  async function submit(e) {
    e.preventDefault();
    setFail('');

    const d = {
      ...f,
      name: f.name.trim(),
      place: f.place.trim(),
      address: f.address.trim(),
      count,
      contact: f.contact.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''),
      action: 'order'
    };

    const x = {};
    if (d.name.length < 2) x.name = 'പേര് നൽകുക · Enter your name';
    if (d.place.length < 2) x.place = 'സ്ഥലം നൽകുക · Enter your place';
    if (!/^[6-9]\d{9}$/.test(d.contact) || /^(\d)\1{9}$/.test(d.contact)) {
      x.contact = '10 അക്ക നമ്പർ നൽകുക · Enter a valid 10-digit number';
    }
    if (!(count >= 1 && count <= C.MAX_COUNT)) x.count = '1-' + C.MAX_COUNT;
    if (!d.payment) x.payment = 'UPI അല്ലെങ്കിൽ Cash തിരഞ്ഞെടുക്കുക · Choose one';
    if (!d.category) x.category = 'IFC അല്ലെങ്കിൽ Other തിരഞ്ഞെടുക്കുക · Choose one';

    setErrs(x);
    if (Object.keys(x).length) return;

    setBusy(true);
    try {
      const j = await post(d);
      if (!j.ok) throw new Error(j.error || 'Order failed');
      setDone({ id: j.id, count, payment: d.payment, category: d.category });
      scrollTo(0, 0);
    } catch (er) {
      const msg = er && er.message ? er.message : '';
      setFail(
        msg && msg.length < 120 && msg !== 'Failed to fetch'
          ? msg
          : 'Could not send. Check your connection and try again.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <main className="wrap">
        <p className="tag">സേവന ഖിസ്സകളൊരുക്കാൻ<br />സ്നേഹത്തിൻ കരുതലേകാം</p>
        <h1 className="title">ബിരിയാണി<br />ചലഞ്ച്</h1>
        <div className="meta">
          <div className="date">2026 ഡിസംബർ 23<small>ബുധൻ</small></div>
          <div className="burst"><div><b>{C.PRICE}</b><br />രൂപ</div></div>
        </div>

        {done ? (
          <section className="card ok">
            <div className="tick">✓</div>
            <h2>ഓർഡർ ലഭിച്ചു!</h2>
            <p>Order received</p>
            <div className="oid">#{done.id}</div>
            <p className="sum">
              {done.count} × {money(C.PRICE)} = <b>{money(done.count * C.PRICE)}</b> · {done.payment} · {done.category}
            </p>
            <p>ഞങ്ങൾ താങ്കളെ വിളിച്ച് സ്ഥിരീകരിക്കും.<br />We will call you to confirm.</p>
            <button className="btn" onClick={() => location.reload()}>മറ്റൊരു ഓർഡർ · New order</button>
          </section>
        ) : (
          <form className="card" onSubmit={submit} noValidate autoComplete="off">
            <Field label="പേര് · Name" err={errs.name}>
              <input value={f.name} onChange={set('name')} maxLength={60} autoComplete="name" />
            </Field>
            <Field label="സ്ഥലം · Place" err={errs.place}>
              <input value={f.place} onChange={set('place')} maxLength={60} />
            </Field>
            <Field label="വിലാസം · Address (optional)" err={errs.address}>
              <textarea
                value={f.address}
                onChange={set('address')}
                maxLength={200}
                rows={2}
                placeholder="House name, landmark, area"
              />
            </Field>
            <Field label="ഫോൺ · Contact" err={errs.contact}>
              <input
                value={f.contact}
                onChange={set('contact')}
                type="tel"
                inputMode="numeric"
                maxLength={14}
                placeholder="10 digit mobile"
                autoComplete="tel"
              />
            </Field>
            <Field plain label="എണ്ണം · Count" err={errs.count}>
              <div className="stepper">
                <button type="button" onClick={() => step(-1)} aria-label="Decrease">−</button>
                <input value={f.count} onChange={set('count')} type="number" inputMode="numeric" min="1" />
                <button type="button" onClick={() => step(1)} aria-label="Increase">+</button>
              </div>
            </Field>
            <Field plain label="പേയ്മെന്റ് · Payment" err={errs.payment}>
              <div className="pay">
                {['UPI', 'Cash'].map(p => (
                  <label key={p} className={f.payment === p ? 'on' : ''}>
                    <input
                      type="radio"
                      name="pay"
                      checked={f.payment === p}
                      onChange={() => setF({ ...f, payment: p })}
                    />
                    {p === 'UPI' ? '📱 UPI' : '💵 Cash'}
                  </label>
                ))}
              </div>
            </Field>
            <Field plain label="വിഭാഗം · Category" err={errs.category}>
              <div className="pay">
                {['IFC', 'Other'].map(c => (
                  <label key={c} className={f.category === c ? 'on' : ''}>
                    <input
                      type="radio"
                      name="category"
                      checked={f.category === c}
                      onChange={() => setF({ ...f, category: c })}
                    />
                    {c === 'IFC' ? '🏫 IFC' : '🔹 Other'}
                  </label>
                ))}
              </div>
            </Field>
            <input
              className="hp"
              tabIndex={-1}
              aria-hidden="true"
              autoComplete="off"
              value={f.website}
              onChange={set('website')}
            />
            <div className="total">
              <span>ആകെ · Total</span>
              <b>{money(count > 0 ? count * C.PRICE : 0)}</b>
            </div>
            {fail && <div className="err" role="alert">{fail}</div>}
            <button className="btn" disabled={busy}>
              {busy ? 'Sending…' : 'ഓർഡർ ചെയ്യുക · Place order'}
            </button>
          </form>
        )}
        <p className="center" style={{ marginTop: 12 }}>
          <a href="#leaderboard">🏆 ആരാണ് മുന്നിൽ? · Leaderboard</a>
        </p>
      </main>
      <footer>
        SKSSF ഹാജിറോഡ് ശാഖ<br />
        <a href="tel:+918301962235">83019 62235</a> · <a href="tel:+918590613541">85906 13541</a>
      </footer>
    </>
  );
}
```[cite: 8]

### 4. `Admin.jsx` (optional — only if you want `Category` shown on cards and in CSV exports)
In `Card` and `exportCsv`, surface `r.category` alongside `r.payment`:
* In `Card`, add `<Chip c="cat">{r.category}</Chip>` next to `<Chip c="{r.payment}">{r.payment}</Chip>`[cite: 3].
* In `exportCsv`, include `'category'` in `h`[cite: 3].

After updating those files, put `Category` in cell `O1` of the `Orders` sheet, deploy a **New version** in Apps Script, and redeploy on Vercel[cite: 1, 3, 4, 8].