/**
 * The script a person puts into their own Google account. It keeps the reminders Daybook gives it and emails each one,
 * from their Gmail to their Gmail, at its time. Nobody else's server is involved.
 */
export const mailScript = (key: string) => `/**
 * DAYBOOK 2027: reminders by email.
 *
 * This runs in your own Google account. It only sends email to you, and it can only do two things:
 * send mail as you, and wake itself up every five minutes. It cannot read your mailbox.
 * To stop it, turn email off in Daybook, or delete this project.
 */
const KEY = '${key}';
const MINUTE = 60 * 1000;

/** Daybook sends its reminders here. Without the key above, nothing happens. */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const got = JSON.parse(e.postData.contents);
    if (got.key !== KEY) return answer({ ok: false, error: 'key' });
    lock.waitLock(20000);
    if (got.type === 'stop') {
      stopWaking();
      PropertiesService.getScriptProperties().deleteAllProperties();
      return answer({ ok: true });
    }
    keepWaking();
    if (got.type === 'test') {
      send([{ title: 'Email reminders are on', body: 'This is how a reminder from Daybook will look.', when: '' }]);
      return answer({ ok: true, left: MailApp.getRemainingDailyQuota() });
    }
    if (got.type !== 'schedule') return answer({ ok: false, error: 'type' });
    const now = Date.now();
    const known = {};
    read('list').forEach(function (x) { known[x.id] = true; });
    const sent = read('sent', {});
    // what was already past when it was first heard of is not worth an email
    got.items.forEach(function (x) { if (x.at < now - MINUTE && !known[x.id]) sent[x.id] = x.at; });
    write('sent', sent);
    write('list', got.items);
    return answer({ ok: true, count: got.items.length, left: MailApp.getRemainingDailyQuota() });
  } catch (error) {
    return answer({ ok: false, error: String(error) });
  } finally {
    lock.releaseLock();
  }
}
function doGet() {
  return ContentService.createTextOutput('Daybook reminders are set up here. Copy this address into Daybook.');
}

/** Runs every five minutes, whether or not Daybook or your computer is on. */
function wake() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const now = Date.now();
    const sent = read('sent', {});
    // three minutes early is better than five minutes late; after three hours it has lost its point
    const due = read('list').filter(function (x) { return x.at <= now + 3 * MINUTE && x.at > now - 180 * MINUTE && !sent[x.id]; });
    if (!due.length || MailApp.getRemainingDailyQuota() < 1) return;
    send(due);
    due.forEach(function (x) { sent[x.id] = x.at; });
    Object.keys(sent).forEach(function (id) { if (sent[id] < now - 2 * 24 * 60 * MINUTE) delete sent[id]; });
    write('sent', sent);
  } finally {
    lock.releaseLock();
  }
}

function send(list) {
  const safe = function (s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const plain = function (s) { return String(s || '').replace(/\\s+/g, ' ').trim(); };
  const subject = list.length === 1 ? plain(list[0].title) : list.length + ' reminders: ' + list.map(function (x) { return plain(x.title); }).join(', ');
  const rows = list.map(function (x) {
    return '<div style="padding:16px 0;border-bottom:1px solid #e6dfce"><div style="font:600 19px Georgia,serif;color:#1f3a2c">' + safe(x.title) + '</div>' +
      (x.when ? '<div style="margin-top:4px;color:#6b6a5c;font-size:14px">' + safe(x.when) + '</div>' : '') +
      (x.body ? '<div style="margin-top:8px;color:#33372f;font-size:15px;line-height:1.5">' + safe(x.body) + '</div>' : '') + '</div>';
  }).join('');
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: ('\\u23F0 ' + subject).slice(0, 180),
    name: 'Daybook 2027',
    body: list.map(function (x) { return [x.title, x.when, x.body].filter(String).join('\\n'); }).join('\\n\\n'),
    htmlBody: '<div style="max-width:520px;margin:0 auto;padding:22px 24px;background:#fdf8ec;border-radius:14px;font-family:Arial,sans-serif"><div style="font:13px Georgia,serif;letter-spacing:2px;color:#6b6a5c">DAYBOOK 2027</div>' + rows + '<div style="padding-top:14px;font:italic 14px Georgia,serif;color:#6b6a5c">Every day is a small step.</div></div>',
  });
}

function keepWaking() {
  const awake = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'wake'; });
  if (!awake) ScriptApp.newTrigger('wake').timeBased().everyMinutes(5).create();
}
function stopWaking() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'wake') ScriptApp.deleteTrigger(t); });
}

/** Google keeps at most nine thousand bytes under one name, so longer lists are kept in pieces. */
function write(name, value) {
  const store = PropertiesService.getScriptProperties();
  const text = JSON.stringify(value).replace(/[\\u007f-\\uffff]/g, function (c) { return '\\\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4); });
  const before = Number(store.getProperty(name) || 0);
  const pieces = {};
  let n = 0;
  for (let i = 0; i < text.length; i += 8000) pieces[name + '.' + n++] = text.slice(i, i + 8000);
  pieces[name] = String(n);
  store.setProperties(pieces);
  for (let i = n; i < before; i++) store.deleteProperty(name + '.' + i);
}
function read(name, empty) {
  const all = PropertiesService.getScriptProperties().getProperties();
  let text = '';
  for (let i = 0; i < Number(all[name] || 0); i++) text += all[name + '.' + i] || '';
  return text ? JSON.parse(text) : empty || [];
}
function answer(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
`;
