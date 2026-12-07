// Spike: nodemailer raw vs normal API against Mailpit (points 1-6).
import nodemailer from 'nodemailer';
const API = 'http://localhost:39281/api/v1';
const log = [];
const logger = { level() {}, trace() {}, debug: (m, ...a) => log.push(format(m, a)), info: (m, ...a) => log.push(format(m, a)), warn: (m, ...a) => log.push(format(m, a)), error: (m, ...a) => log.push(format(m, a)), fatal() {} };
function format(m, a) { if (typeof m === 'object') { m = a.shift(); } let i = 0; return String(m).replace(/%s/g, () => String(a[i++])); }
const t = nodemailer.createTransport({ host: 'localhost', port: 39225, secure: false, logger, debug: true });

const CRLF = '\r\n';
const subject = 'Booking confirmed: Café culture – ünïcode';
const body = ['Hello Spike Person,', '', 'your place on "Café culture – ünïcode" is booked.', '',
  'To cancel, open http://localhost:8080/cancel?token=abcdef0123456789abcdef0123456789', '',
  'Staff Development', ''].join(CRLF);
const raw = ['To: sem-1-spike@example.org', `Subject: ${subject}`, 'From: seminars@example.org',
  'Content-Type: text/plain; charset=utf-8', '', body].join(CRLF);

async function latest() { const r = await (await fetch(`${API}/messages?limit=1`)).json(); return r.messages[0]; }
async function rawOf(id) { return await (await fetch(`${API}/message/${id}/raw`)).text(); }
async function msgOf(id) { return await (await fetch(`${API}/message/${id}`)).json(); }
const show = s => s.replace(/\r\n/g, '\\r\\n\n').replace(/token=[0-9a-f]+/, 'token=abcd…');
const headerNames = s => s.split('\r\n\r\n')[0].split('\r\n').filter(l => !/^\s/.test(l)).map(l => l.split(':')[0]);

async function run(label, mail) {
  log.length = 0;
  let info, err;
  try { info = await t.sendMail(mail); } catch (e) { err = e; }
  console.log(`\n===== ${label} =====`);
  if (err) { console.log('SEND ERROR:', err.code, err.message); console.log(log.filter(l => /MAIL FROM|RCPT|^S: 5|^S: 4/.test(l)).join('\n')); return; }
  console.log('envelope:', JSON.stringify(info.envelope), 'response:', info.response);
  console.log('SMTP:', log.filter(l => /MAIL FROM|RCPT TO|^S: 250-|SMTPUTF8|8BITMIME/.test(l)).join('\n     '));
  const m = await latest();
  const r = await rawOf(m.ID);
  const d = await msgOf(m.ID);
  console.log('--- raw as received ---\n' + show(r));
  console.log('--- headers received:', headerNames(r).join(', '));
  console.log('--- Mailpit decoded Subject:', JSON.stringify(d.Subject), 'From:', JSON.stringify(d.From), 'ReturnPath:', JSON.stringify(d.ReturnPath));
  console.log('--- Text ends with:', JSON.stringify(d.Text.slice(-25)));
  if (mail.raw) {
    const sent = Buffer.isBuffer(mail.raw) ? mail.raw.toString() : mail.raw;
    const idx = r.indexOf(sent);
    console.log('--- sent bytes found verbatim in received:', idx >= 0, 'prefix added by receiver:', JSON.stringify(idx >= 0 ? r.slice(0, idx) : null), 'suffix:', JSON.stringify(idx >= 0 ? r.slice(idx + sent.length) : null));
  }
}

await fetch(`${API}/messages`, { method: 'DELETE' });
console.log('--- raw as sent ---\n' + show(raw));
let t0 = performance.now(); const v = await t.verify(); console.log('verify():', v, (performance.now() - t0).toFixed(1), 'ms');
t0 = performance.now(); await t.verify(); console.log('verify() 2nd:', (performance.now() - t0).toFixed(1), 'ms');

await run('1-3 raw string', { envelope: { from: 'seminars@example.org', to: 'sem-1-spike@example.org' }, raw });
await run('1-3 raw Buffer', { envelope: { from: 'seminars@example.org', to: 'sem-1-spike@example.org' }, raw: Buffer.from(raw, 'utf8') });
const rawEmptyFrom = raw.replace('From: seminars@example.org', 'From: ');
await run("4 empty From, envelope.from ''", { envelope: { from: '', to: 'sem-1-spike@example.org' }, raw: rawEmptyFrom });
await run('4 empty From, envelope.from null', { envelope: { from: null, to: 'sem-1-spike@example.org' }, raw: rawEmptyFrom });
await run('4 empty From, envelope without from', { envelope: { to: 'sem-1-spike@example.org' }, raw: rawEmptyFrom });
await run('5 normal API', { from: 'seminars@example.org', to: 'sem-1-spike@example.org', subject, text: body });
await run('5b normal API, ASCII text', { from: 'seminars@example.org', to: 'sem-1-spike@example.org', subject: 'Booking confirmed: Plain', text: 'Hello\r\n\r\nStaff Development\r\n' });
t.close();
