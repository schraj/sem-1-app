// Signing out (F-01.02): legacy's rule (logout.php at cd6344d) empties and destroys the session, whoever holds it,
// signed in or not, and asks for nothing more (B-06 kept: no confirmation, no cross-site check).
import type { SessionApi } from "../session/session.server";

/** Ends the sign-in held by this session, if any: the session is deleted on the server (A5). */
export async function signOut(session: Pick<SessionApi, "signOut">): Promise<void> {
  await session.signOut();
}
