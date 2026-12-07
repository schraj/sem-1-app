/**
 * Runs `work` and collects every uncaught exception raised while it runs and shortly after (a socket's events arrive
 * on later turns), so a test can assert there was none: an error emitted with no listener would stop the application.
 */
export async function uncaughtDuring(work: () => Promise<void>, settleMs = 200): Promise<unknown[]> {
  const seen: unknown[] = [];
  const collect = (err: unknown) => void seen.push(err);
  process.on("uncaughtException", collect);
  try {
    await work();
    await new Promise((resolve) => setTimeout(resolve, settleMs));
  } finally {
    process.off("uncaughtException", collect);
  }
  return seen;
}
