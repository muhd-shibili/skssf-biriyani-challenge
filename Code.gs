/**
 * Biryani Challenge – Google Sheets backend (Apps Script Web App)
 * ---------------------------------------------------------------
 * 1) Paste this whole file into Extensions > Apps Script (replace everything).
 * 2) Run  setup()  once.
 * 3) Project Settings > Script properties > ADMIN_PASSWORD = your password.
 * 4) Deploy > Manage deployments > Edit (pencil) > Version: NEW VERSION > Deploy.
 * 5) Open your /exec URL in a browser: it must show  "version":"<VERSION below>".
 *
 * Sheet columns (tab "Orders"):
 *  A ID | B Time | C Name | D Place | E Contact | F Count | G Amount | H Status |
 *  I Taken By | J Payment | K Delivery | L Delivered At | M Address | N Delivery Date
 */
const VERSION = '2026-12-18-v5';
const SHEET = 'Orders', PEOPLE_SHEET = 'Collectors';
const PRICE = 120, MAX_COUNT = 200;
const DELIVERY_DATES = ['2026-12-23', '2026-12-24'];     // <-- EDIT: your two delivery dates (yyyy-mm-dd)
const HEAD = ['ID', 'Time', 'Name', 'Place', 'Contact', 'Count', 'Amount', 'Status', 'Taken By', 'Payment', 'Delivery', 'Delivered At', 'Address', 'Delivery Date'];
const STATUSES = ['Pending', 'Confirmed', 'Cancelled'];

/* ---------- setup ---------- */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  const fresh = String(sh.getRange(1, 1).getValue()) === '';
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]);       // also renames "Column 1..4" headers
  if (fresh) { sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold').setBackground('#FFC20E'); sh.setFrozenRows(1); }
  sh.getRange('N:N').setNumberFormat('ddd, d mmm yyyy');
  peopleSheet();
}

/* ---------- helpers ---------- */
const sheet = () => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET);
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function safe(s) { s = String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim(); return /^[=+\-@]/.test(s) ? "'" + s : s; }
const iso = v => v instanceof Date ? v.toISOString() : String(v == null ? '' : v);
const dstr = v => v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(v == null ? '' : v).trim();
const digits = v => String(v == null ? '' : v).replace(/\D/g, '').slice(-10);

function doGet() { return out({ ok: true, service: 'biryani-challenge', version: VERSION, dates: DELIVERY_DATES }); }

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    switch (d.action) {                                            // public actions
      case 'order': return out(addOrder(d));
      case 'login': return out(login(d.password));
      case 'meta': return out({ ok: true, version: VERSION, people: getPeople(), dates: DELIVERY_DATES });
      case 'collectors': return out({ ok: true, people: getPeople() });
      case 'leaderboard': return out({ ok: true, board: leaderboard() });
    }
    if (!validToken(d.token)) return out({ ok: false, error: 'auth' });
    switch (d.action) {                                            // admin actions
      case 'list': return out({ ok: true, rows: listOrders() });
      case 'status': return out(setStatus(d.id, d.status));
      case 'delivery': return out(setDelivery(d.id, d.delivered));
      case 'delete': return out(deleteOrder(d.id));
      case 'addCollector': return out(addPerson(d.name));
      case 'removeCollector': return out(removePerson(d.name));
    }
    return out({ ok: false, error: 'bad request' });
  } catch (err) {
    console.error(String(err && err.stack || err));
    return out({ ok: false, error: 'server error', detail: String(err && err.message || err).slice(0, 140) });
  }
}

/* ---------- people (who takes orders) ---------- */
function peopleSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(PEOPLE_SHEET);
  if (!sh) { sh = ss.insertSheet(PEOPLE_SHEET); sh.getRange(1, 1, 1, 2).setValues([['Name', 'Added']]).setFontWeight('bold').setBackground('#FFC20E'); }
  return sh;
}
function getPeople() {
  const cache = CacheService.getScriptCache(), hit = cache.get('people');
  if (hit) return JSON.parse(hit);
  const sh = peopleSheet(), n = sh.getLastRow() - 1;
  const list = n > 0 ? sh.getRange(2, 1, n, 1).getValues().map(r => String(r[0]).trim()).filter(Boolean) : [];
  cache.put('people', JSON.stringify(list), 300);
  return list;
}
function addPerson(name) {
  name = safe(String(name || '').replace(/\s+/g, ' ')).slice(0, 40);
  if (name.length < 2) return { ok: false, error: 'Enter a name' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    CacheService.getScriptCache().remove('people');
    if (getPeople().some(p => p.toLowerCase() === name.toLowerCase())) return { ok: false, error: 'Already added' };
    peopleSheet().appendRow([name, new Date()]);
    CacheService.getScriptCache().remove('people');
    return { ok: true, people: getPeople() };
  } finally { lock.release(); }
}
function removePerson(name) {
  const sh = peopleSheet(), n = sh.getLastRow() - 1;
  if (n < 1) return { ok: false, error: 'Not found' };
  const i = sh.getRange(2, 1, n, 1).getValues().map(r => String(r[0]).trim().toLowerCase()).indexOf(String(name).trim().toLowerCase());
  if (i < 0) return { ok: false, error: 'Not found' };
  sh.deleteRow(i + 2);
  CacheService.getScriptCache().remove('people');
  return { ok: true, people: getPeople() };
}

/* ---------- orders ---------- */
function nextId(sh) {
  const n = sh.getLastRow() - 1; let max = 1000;
  if (n > 0) sh.getRange(2, 1, n, 1).getValues().forEach(r => { const v = Number(r[0]); if (isFinite(v) && v > max) max = v; });
  return max + 1;
}
function addOrder(d) {
  if (d.website) return { ok: true, id: '0000' };                                   // honeypot (bots)
  const name = safe(d.name), place = safe(d.place), address = safe(String(d.address || '').slice(0, 200));
  const contact = digits(d.contact), payment = String(d.payment || ''), date = String(d.date || '');
  const count = parseInt(d.count, 10);
  let takenBy = safe(d.takenBy);
  if (name.length < 2 || name.length > 60) return { ok: false, error: 'Invalid name' };
  if (place.length < 2 || place.length > 60) return { ok: false, error: 'Invalid place' };
  if (!/^[6-9]\d{9}$/.test(contact)) return { ok: false, error: 'Invalid phone number' };
  if (!(count >= 1 && count <= MAX_COUNT)) return { ok: false, error: 'Invalid count' };
  if (DELIVERY_DATES.indexOf(date) < 0) return { ok: false, error: 'Choose a delivery date' };
  if (['UPI', 'Cash'].indexOf(payment) < 0) return { ok: false, error: 'Choose UPI or Cash' };
  const people = getPeople();
  if (people.length) {
    const hit = people.filter(p => p.toLowerCase() === takenBy.toLowerCase())[0];
    if (!hit) return { ok: false, error: 'Select who took the order' };
    takenBy = hit;
  } else if (takenBy.length < 2) return { ok: false, error: 'Select who took the order' };

  const cache = CacheService.getScriptCache(), key = 'o_' + contact;
  if (cache.get(key)) return { ok: false, error: 'Please wait a few seconds before ordering again' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = sheet(), last = sh.getLastRow();
    if (last > 1) {                                                                  // one order per number (cancelled ones don't count)
      const v = sh.getRange(2, 5, last - 1, 4).getValues();                          // E contact, F count, G amount, H status
      for (let i = 0; i < v.length; i++) if (digits(v[i][0]) === contact && v[i][3] !== 'Cancelled') return { ok: false, error: 'DUPLICATE' };
    }
    const id = nextId(sh), p = date.split('-').map(Number);
    sh.appendRow([id, new Date(), name, place, Number(contact), count, count * PRICE, 'Pending', takenBy, payment, 'Not Delivered', '', address, new Date(p[0], p[1] - 1, p[2])]);
    try { cache.put(key, '1', 20); } catch (e) { console.error(String(e)); }
    CacheService.getScriptCache().remove('lb');
    return { ok: true, id: id };
  } finally { try { lock.release(); } catch (e) { console.error(String(e)); } }
}

function listOrders() {
  const sh = sheet(), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 14).getValues().filter(r => String(r[0]).trim() !== '').map(r => ({
    id: String(r[0]), time: iso(r[1]), name: String(r[2]), place: String(r[3]), contact: String(r[4]),
    count: Number(r[5]) || 0, amount: Number(r[6]) || 0, status: r[7] || 'Pending',
    takenBy: String(r[8] || 'Unassigned'), payment: String(r[9] || '-'), delivery: r[10] || 'Not Delivered',
    deliveredAt: iso(r[11]), address: String(r[12] || ''), date: dstr(r[13])
  }));
}
function findRow(id) {
  const sh = sheet(), n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const i = sh.getRange(2, 1, n, 1).getValues().map(r => String(r[0])).indexOf(String(id));
  return i < 0 ? 0 : i + 2;
}
function setStatus(id, status) {
  if (STATUSES.indexOf(status) < 0) return { ok: false, error: 'Bad status' };
  const row = findRow(id); if (!row) return { ok: false, error: 'Not found' };
  const sh = sheet(); sh.getRange(row, 8).setValue(status);
  if (status === 'Cancelled') sh.getRange(row, 11, 1, 2).setValues([['Not Delivered', '']]);
  CacheService.getScriptCache().remove('lb');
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
  sheet().deleteRow(row); CacheService.getScriptCache().remove('lb');
  return { ok: true };
}

/* ---------- public leaderboard (counts only, no customer data) ---------- */
function leaderboard() {
  const cache = CacheService.getScriptCache(), hit = cache.get('lb');
  if (hit) return JSON.parse(hit);
  const m = {};
  getPeople().forEach(p => { m[p.toLowerCase()] = { name: p, orders: 0, biryani: 0 }; });
  const sh = sheet(), n = sh.getLastRow() - 1;
  if (n > 0) sh.getRange(2, 6, n, 4).getValues().forEach(r => {                      // F count, G amount, H status, I takenBy
    const nm = String(r[3] || '').trim();
    if (r[2] === 'Cancelled' || !nm || nm === 'Unassigned') return;
    const k = nm.toLowerCase(); m[k] = m[k] || { name: nm, orders: 0, biryani: 0 };
    m[k].orders++; m[k].biryani += Number(r[0]) || 0;
  });
  const board = Object.keys(m).map(k => m[k]).sort((a, b) => b.orders - a.orders || b.biryani - a.biryani);
  cache.put('lb', JSON.stringify(board), 15);
  return board;
}

/* ---------- admin login ---------- */
function login(pw) {
  const cache = CacheService.getScriptCache();
  if (Number(cache.get('fails') || 0) >= 5) return { ok: false, error: 'Too many attempts. Try again in 15 minutes.' };
  const real = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (!real || String(pw) !== real) { cache.put('fails', String(Number(cache.get('fails') || 0) + 1), 900); return { ok: false, error: 'Wrong password' }; }
  cache.remove('fails');
  const t = Utilities.getUuid() + Utilities.getUuid();
  cache.put('t_' + t, '1', 21600);                                                   // 6 hours
  return { ok: true, token: t };
}
const validToken = t => !!t && !!CacheService.getScriptCache().get('t_' + t);