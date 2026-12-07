import net, { type AddressInfo } from "node:net";

/**
 * A TCP proxy to PostgreSQL that can stop answering: once stalled it keeps every connection open and forwards nothing
 * in either direction, as a database (or the network to it) that hangs without closing anything.
 */
export async function stallableProxyTo(target: { host: string; port: number }) {
  let stalled = false;
  const sockets = new Set<net.Socket>();
  const server = net.createServer((client) => {
    const upstream = net.connect(target.port, target.host);
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on("error", () => undefined);
    }
    client.on("data", (d) => void (stalled || upstream.write(d)));
    upstream.on("data", (d) => void (stalled || client.write(d)));
    client.on("close", () => upstream.destroy());
    upstream.on("close", () => client.destroy());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as AddressInfo).port,
    stall: () => void (stalled = true),
    close: () => {
      for (const s of sockets) s.destroy();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
