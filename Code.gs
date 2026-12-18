/**
 * Biryani Challenge – Google Sheets backend (Apps Script Web App)
 * 1) Run setup() once.  2) Project Settings > Script properties > add ADMIN_PASSWORD.
 * 3) Deploy > New deployment > Web app > Execute as: Me, Access: Anyone.
 */
const SHEET = 'Orders', PRICE = 120, MAX_COUNT = 200;
const HEAD = ['ID', 'Time', 'Name', 'Place', 'Contact', 'Count', 'Amount', 'Status', 'Taken By', 'Payment', 'Delivery', 'Delivered At'];
const STATUSES = ['Pending', 'Confirmed', 'Cancelled'];

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#FFC20E');
  sh.getRange('E:E').setNumberFormat('@');
  sh.setFrozenRows(1);
}

function doGet() { return out({ ok: true, service: 'biryani-challenge' }); }

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.action === 'order') return out(addOrder(d));
    if (d.action === 'login') return out(login(d.password));
    if (!validToken(d.token)) return out({ ok: false, error: 'auth' });
    if (d.action === 'list') return out({ ok: true, rows: listOrders() });
    if (d.action === 'status') return out(setStatus(d.id, d.status));
    if (d.action === 'delivery') return out(setDelivery(d.id, d.delivered));
    if (d.action === 'delete') return out(deleteOrder(d.id));
    return out({ ok: false, error: 'bad request' });
  } catch (err) { console.error(String(err && err.stack || err)); return out({ ok: false, error: 'server error' }); }
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
const safe = s => { s = String(s).replace(/[\u0000-\u001f<>]/g, '').trim(); return /^[=+\-@]/.test(s) ? "'" + s : s; };
const sheet = () => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET);

function addOrder(d) {
  if (d.website) return { ok: true, id: '0000' };                      // honeypot: bots
  const name = safe(d.name || ''), place = safe(d.place || '');
  const contact = String(d.contact || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  const takenBy = safe(d.takenBy || ''), payment = String(d.payment || '');
  const count = parseInt(d.count, 10);
  if (name.length < 2 || name.length > 60) return { ok: false, error: 'Invalid name' };
  if (place.length < 2 || place.length > 60) return { ok: false, error: 'Invalid place' };
  if (!/^[6-9]\d{9}$/.test(contact)) return { ok: false, error: 'Invalid phone number' };
  if (takenBy.length < 2 || takenBy.length > 60) return { ok: false, error: 'Select who took the order' };
  if (['UPI', 'Cash'].indexOf(payment) < 0) return { ok: false, error: 'Choose UPI or Cash' };
  if (!(count >= 1 && count <= MAX_COUNT)) return { ok: false, error: 'Invalid count' };
  const cache = CacheService.getScriptCache(), key = 'o_' + contact;
  if (cache.get(key)) return { ok: false, error: 'Please wait a few seconds before ordering again' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = sheet(), id = Math.max(1000, sh.getLastRow() > 1 ? Number(sh.getRange(sh.getLastRow(), 1).getValue()) : 1000) + 1;
    sh.appendRow([id, new Date(), name, place, contact, count, count * PRICE, 'Pending', takenBy, payment, 'Not Delivered', '']);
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
  return sh.getRange(2, 1, n, 12).getValues().map(r => ({
    id: String(r[0]), time: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), name: r[2], place: r[3],
    contact: String(r[4]), count: Number(r[5]), amount: Number(r[6]), status: r[7],
    takenBy: r[8] || 'Unassigned', payment: r[9] || '-', delivery: r[10] || 'Not Delivered',
    deliveredAt: r[11] instanceof Date ? r[11].toISOString() : ''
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
