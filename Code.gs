/**
 * Biryani Challenge – Google Sheets backend (Apps Script Web App)
 * 1) Run setup() once.  2) Project Settings > Script properties > add ADMIN_PASSWORD.
 * 3) Deploy > New deployment (or Manage deployments > Edit > New version) > Web app > Execute as: Me, Access: Anyone.
 */
const SHEET = 'Orders', PRICE = 120, MAX_COUNT = 200;
const HEAD = ['ID', 'Time', 'Name', 'Place', 'Contact', 'Count', 'Amount', 'Status', 'Taken By', 'Payment', 'Delivery', 'Delivered At', 'Address', 'Delivery Date'];
const DATE_MIN = '2026-12-23', DATE_MAX = '2026-12-31';   // allowed delivery dates (keep in sync with config.js)
const STATUSES = ['Pending', 'Confirmed', 'Cancelled'];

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
  const takenBy = safe(d.takenBy || '');
  const payment = String(d.payment || '');
  const count = parseInt(d.count, 10);
  const date = String(d.date || DATE_MIN);
  if (name.length < 2 || name.length > 60) return { ok: false, error: 'Invalid name' };
  if (place.length < 2 || place.length > 60) return { ok: false, error: 'Invalid place' };
  if (!/^[6-9]\d{9}$/.test(contact)) return { ok: false, error: 'Invalid phone number' };
  if (['UPI', 'Cash'].indexOf(payment) < 0) return { ok: false, error: 'Choose UPI or Cash' };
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
    sh.appendRow([id, new Date(), name, place, contact, count, count * PRICE, 'Pending', takenBy, payment, 'Not Delivered', '', address]);
    sh.getRange(sh.getLastRow(), 14).setNumberFormat('@').setValue(date);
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
  return sh.getRange(2, 1, n, 14).getValues().map(r => ({
    id: String(r[0]), time: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), name: r[2], place: r[3],
    contact: String(r[4]), count: Number(r[5]), amount: Number(r[6]), status: r[7],
    takenBy: r[8] || '', payment: r[9] || '-', delivery: r[10] || 'Not Delivered',
    deliveredAt: r[11] instanceof Date ? r[11].toISOString() : '', address: String(r[12] || ''),
    date: r[13] instanceof Date ? Utilities.formatDate(r[13], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(r[13] || '')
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