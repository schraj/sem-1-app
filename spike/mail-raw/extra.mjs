// Spike: trailing empty line, LF-only input, and raw 8-bit against a server without 8BITMIME/SMTPUTF8.
import nodemailer from 'nodemailer';
import { SMTPServer } from 'smtp-server';
const API = 'http://localhost:39281/api/v1';
const CRLF = '\r\n';
const head = ['To: sem-1-spike@example.org', 'Subject: Booking confirmed: Café culture – ünïcode', 'From: seminars@example.org', 'Content-Type: text/plain; charset=utf-8', ''];
const t = nodemailer.createTransport({ host: 'localhost', port: 39225 });
const latestRaw = async () => { const m = (await (await fetch(`${API}/messages?limit=1`)).json()).messages[0]; return [await (await fetch(`${API}/message/${m.ID}/raw`)).text(), await (await fetch(`${API}/message/${m.ID}`)).json()]; };

// A: body "Staff Development" CRLF + one empty line CRLF
const rawA = [...head, 'Hello', '', 'Staff Development', '', ''].join(CRLF);
await t.sendMail({ envelope: { from: 'seminars@example.org', to: 'sem-1-spike@example.org' }, raw: rawA });
let [r, d] = await latestRaw();
console.log('A sent tail:', JSON.stringify(rawA.slice(-24)), '\n  recv tail:', JSON.stringify(r.slice(-24)), '\n  verbatim:', r.endsWith(rawA), ' Text tail:', JSON.stringify(d.Text.slice(-24)));

// B: LF-only raw input
const rawB = [...head, 'Hello', '', 'Staff Development', '', ''].join('\n');
await t.sendMail({ envelope: { from: 'seminars@example.org', to: 'sem-1-spike@example.org' }, raw: rawB });
[r] = await latestRaw();
console.log('B LF-only input -> received has CRLF:', r.includes('Hello\r\n'), 'bare LF present:', /[^\r]\n/.test(r), 'tail:', JSON.stringify(r.slice(-24)));

// C: line starting with "." (dot-stuffing check)
const rawC = [...head, '.dot line', 'Staff Development', '', ''].join(CRLF);
await t.sendMail({ envelope: { from: 'seminars@example.org', to: 'sem-1-spike@example.org' }, raw: rawC });
[r] = await latestRaw();
console.log('C dot line preserved:', r.includes('\r\n.dot line\r\n'));
t.close();

// D: server without 8BITMIME and SMTPUTF8, capture what arrives
let got = null, mailFrom = null;
const srv = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], hide8BITMIME: true, hideSMTPUTF8: true, logger: false,
  onMailFrom(a, s, cb) { mailFrom = a; cb(); },
  onData(stream, s, cb) { const ch = []; stream.on('data', c => ch.push(c)); stream.on('end', () => { got = Buffer.concat(ch); cb(); }); } });
await new Promise(res => srv.listen(39226, '127.0.0.1', res));
const t2 = nodemailer.createTransport({ host: '127.0.0.1', port: 39226 });
try {
  const info = await t2.sendMail({ envelope: { from: 'seminars@example.org', to: 'sem-1-spike@example.org' }, raw: rawA });
  console.log('D no-8BITMIME server: accepted', info.response, '| MAIL FROM args:', JSON.stringify(mailFrom.args), '| bytes identical:', got.equals(Buffer.from(rawA)));
} catch (e) { console.log('D error', e.message); }
// D2: same with normal API with utf8 subject
await t2.sendMail({ from: 'seminars@example.org', to: 'sem-1-spike@example.org', subject: 'Booking confirmed: Café', text: 'Café\r\n' });
console.log('D2 normal API on no-8BITMIME server, MAIL FROM args:', JSON.stringify(mailFrom.args), 'CTE:', /Content-Transfer-Encoding: (\S+)/.exec(got.toString())[1]);
t2.close(); await new Promise(res => srv.close(res));
