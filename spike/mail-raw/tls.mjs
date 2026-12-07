// Spike: STARTTLS + AUTH with a self-signed cert (smtp-server), and requireTLS against Mailpit.
import nodemailer from 'nodemailer';
import { SMTPServer } from 'smtp-server';
import selfsigned from 'selfsigned';
const pems = await selfsigned.generate([{ name: 'commonName', value: 'localhost' }], { days: 1, keySize: 2048,
  extensions: [{ name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }] }] });
const raw = ['To: sem-1-spike@example.org', 'Subject: Booking confirmed: Café', 'From: seminars@example.org', 'Content-Type: text/plain; charset=utf-8', '', 'Staff Development', '', ''].join('\r\n');
const events = [];
let got;
const srv = new SMTPServer({ key: pems.private, cert: pems.cert, authMethods: ['PLAIN', 'LOGIN'], logger: false,
  onConnect(s, cb) { events.push(`connect secure=${s.secure}`); cb(); },
  onSecure(sock, s, cb) { events.push('STARTTLS upgraded'); cb(); },
  onAuth(auth, s, cb) { events.push(`AUTH ${auth.method} user=${auth.username} secure=${s.secure}`); return auth.username === 'spike' && auth.password === 'pw' ? cb(null, { user: 'spike' }) : cb(new Error('Invalid username or password')); },
  onMailFrom(a, s, cb) { events.push(`MAIL FROM secure=${s.secure} user=${s.user}`); cb(); },
  onData(stream, s, cb) { const ch = []; stream.on('data', c => ch.push(c)); stream.on('end', () => { got = Buffer.concat(ch); cb(); }); } });
await new Promise(r => srv.listen(39227, '127.0.0.1', r));
const base = { host: 'localhost', port: 39227, secure: false, auth: { user: 'spike', pass: 'pw' } };
const env = { envelope: { from: 'seminars@example.org', to: 'sem-1-spike@example.org' }, raw };
async function attempt(label, opts, mail = env) {
  events.length = 0; got = null;
  const t = nodemailer.createTransport(opts);
  try { const i = await t.sendMail(mail); console.log(`${label}: OK ${i.response}`); }
  catch (e) { console.log(`${label}: FAIL code=${e.code} ${e.message}`); }
  console.log('   server saw:', events.join(' | ') || '(nothing)', got ? `| body identical: ${got.equals(Buffer.from(typeof mail.raw === 'string' ? mail.raw.replace(/\r?\n/g, '\r\n') : ''))}` : '');
  t.close();
}
await attempt('7a STARTTLS + AUTH, tls.ca = test cert', { ...base, tls: { ca: pems.cert } });
await attempt('7a2 same + requireTLS:true', { ...base, requireTLS: true, tls: { ca: pems.cert } });
await attempt('7b no ca (default verification)', { ...base });
await attempt('7c wrong password', { ...base, auth: { user: 'spike', pass: 'nope' }, tls: { ca: pems.cert } });
await attempt('7d ignoreTLS:true + auth (plain-text auth)', { ...base, ignoreTLS: true });
await attempt('7e LF-only raw to this server', { ...base, tls: { ca: pems.cert } }, { ...env, raw: raw.replace(/\r\n/g, '\n') });
const vt = nodemailer.createTransport({ ...base, tls: { ca: pems.cert } });
let t0 = performance.now(); console.log('7f verify() with STARTTLS+AUTH:', await vt.verify(), (performance.now() - t0).toFixed(1), 'ms', '| server saw:', events.join(' | ')); vt.close();
events.length = 0;
await new Promise(r => srv.close(r));

// Mailpit without TLS
await attempt('7g requireTLS:true vs Mailpit (no STARTTLS)', { host: 'localhost', port: 39225, requireTLS: true });
const mv = nodemailer.createTransport({ host: 'localhost', port: 39225, requireTLS: true });
try { await mv.verify(); console.log('7h verify() requireTLS vs Mailpit: OK'); } catch (e) { console.log(`7h verify() requireTLS vs Mailpit: FAIL code=${e.code} ${e.message}`); }
mv.close();
await attempt('7i auth set, no requireTLS, vs Mailpit (no AUTH, no TLS)', { host: 'localhost', port: 39225, auth: { user: 'spike', pass: 'pw' } });
