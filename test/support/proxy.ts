import { once } from 'node:events';
import net from 'node:net';

/**
 * A TCP proxy in front of the app that can cut the line.
 * Chromium's offline mode leaves an open SSE stream running, so it cannot test reconnection.
 */
export class Proxy {
  private readonly sockets = new Set<net.Socket>();
  private readonly target: URL;
  private server!: net.Server;
  private port = 0;

  constructor(baseURL: string) {
    this.target = new URL(baseURL);
  }

  get url() {
    return `http://localhost:${this.port}`;
  }

  /** Accept connections, on the same port after a cut. */
  async start() {
    this.server = net.createServer((client) => {
      const upstream = net.connect(Number(this.target.port || 80), this.target.hostname);
      for (const [from, to] of [[client, upstream], [upstream, client]]) {
        this.sockets.add(from);
        from.pipe(to);
        from.on('error', () => to.destroy());
        from.on('close', () => {
          this.sockets.delete(from);
          to.destroy();
        });
      }
    });
    this.server.listen(this.port);
    await once(this.server, 'listening');
    this.port = (this.server.address() as net.AddressInfo).port;
  }

  /** Drop every connection and refuse new ones. */
  async cut() {
    if (!this.server.listening) return;
    const closed = once(this.server, 'close');
    this.server.close();
    for (const socket of this.sockets) socket.destroy();
    await closed;
  }
}
