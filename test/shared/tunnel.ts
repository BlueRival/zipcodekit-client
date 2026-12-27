// A way to a database that a test can cut: the connections of a client then end, as they do when a
// server restarts or a network fails. It works for every database that has a host and a port.

import { once } from 'node:events';
import { connect as dial, createServer } from 'node:net';

export interface Tunnel {
  /** The address of the database, through the tunnel. */
  readonly url: string;
  /** Ends every connection. New ones work. */
  cut(): void;
  close(): Promise<void>;
}

const HOST = '127.0.0.1';

/** Opens a tunnel to the database at this address. */
export async function openTunnel(url: string): Promise<Tunnel> {
  const { hostname, port } = new URL(url);
  const sockets = new Set<ReturnType<typeof dial>>();
  const server = createServer(incoming => {
    const outgoing = dial(Number(port), hostname);
    for (const socket of [incoming, outgoing]) {
      sockets.add(socket);
      // An end that comes as an error is an end too.
      socket.on('error', () => {});
      socket.on('close', () => {
        sockets.delete(socket);
      });
    }
    incoming.pipe(outgoing).pipe(incoming);
  });
  server.listen(0, HOST);
  await once(server, 'listening');
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('The tunnel has no port.');
  }
  const through = new URL(url);
  through.host = `${HOST}:${String(address.port)}`;
  const cut = (): void => {
    for (const socket of sockets) {
      socket.destroy();
    }
  };
  return {
    url: through.href,
    cut,
    async close() {
      const closed = once(server, 'close');
      server.close();
      cut();
      await closed;
    },
  };
}
