// Sets the password of the account(s) with this exact email address (DR-05, A14):
//   npm run set-password -- anna.berg@example.org
// The password is asked for, never taken as an argument (it would stay in the shell's history). On a terminal it is
// typed twice without being shown; otherwise the first line of standard input is read.
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { hashPassword } from "../server/auth/password.server";
import { setPasswordHash } from "../server/db/accounts.server";
import { closeDb } from "../server/db/pool.server";

function fail(message: string): never {
  console.error(`set-password: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length !== 1) fail("give only the account's email address; the password is asked for, never given as an argument");
const email = args[0]!;

async function ask(prompt: string): Promise<string> {
  const silent = new Writable({ write: (_chunk, _enc, done) => done() });
  const rl = createInterface({ input: process.stdin, output: silent, terminal: true });
  process.stdout.write(prompt);
  const answer = await rl.question("");
  rl.close();
  process.stdout.write("\n");
  return answer;
}

async function firstLine(): Promise<string> {
  const rl = createInterface({ input: process.stdin });
  for await (const line of rl) {
    rl.close();
    return line;
  }
  return "";
}

let password: string;
if (process.stdin.isTTY) {
  password = await ask("New password: ");
  if ((await ask("Again: ")) !== password) fail("the two passwords differ; nothing was changed");
} else {
  password = await firstLine();
}
if (password === "") fail("the password is empty; nothing was changed");

const changed = await setPasswordHash(email, await hashPassword(password));
await closeDb();
if (changed === 0) fail(`no account has the address "${email}"; nothing was changed`);
console.log(`password set on ${changed} account${changed === 1 ? "" : "s"} with the address ${email}`);
