import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StpWebSocketsConnector } from '../src/stpconnector.ts';

/*
 * STP-2120. A lost connection is retried until the bridge is back, and a client that named no session
 * replays none.
 *
 * The bridge here is simulated, not recorded from STP. Its one assumption about sessions is the public
 * contract's (json-api, Register): the client joins the sessionId sent, or the connection's default
 * session when it is omitted, and the answer is that session id.
 */

const LOST = 'Lost connection to STP. Retrying until it is back; check that the service is running';

const bridge = {
  up: true,
  /** How Register is answered */
  register: 'ok' as 'ok' | 'refuse' | 'silent',
  /** A connection that is neither accepted nor refused */
  hang: false,
  defaultSession: 'default-1',
  sockets: [] as FakeSocket[],
  attempts: [] as number[],
  registers: [] as any[],
  get open() {
    return this.sockets.filter((s) => s.readyState === 1);
  },
  /** The bridge goes away; a browser raises error and then close on each live socket */
  drop() {
    this.up = false;
    for (const s of this.open) s.lose();
  },
};

class FakeSocket {
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;
  readyState = 0;
  onopen: any = null;
  onclose: any = null;
  onerror: any = null;
  onmessage: any = null;

  constructor(readonly url: string) {
    bridge.sockets.push(this);
    bridge.attempts.push(Date.now());
    queueMicrotask(() => {
      if (this.readyState !== 0 || bridge.hang) return;
      if (!bridge.up) return this.lose();
      this.readyState = 1;
      this.onopen?.({});
    });
  }

  lose() {
    this.readyState = 3;
    this.onerror?.({});
    this.onclose?.({});
  }

  send(data: string) {
    const msg = JSON.parse(data);
    const inner = JSON.parse(msg.params.jsonRequest);
    if (inner.method !== 'Register') return;
    bridge.registers.push(inner.params);
    if (bridge.register === 'silent') return;
    const success = bridge.register === 'ok';
    const result = success ? (inner.params.sessionId ?? bridge.defaultSession) : 'not ready';
    const answer = { method: 'RequestResponse', params: { cookie: msg.params.cookie, success, result } };
    queueMicrotask(() => this.onmessage?.({ data: JSON.stringify(answer) }));
  }

  close() {
    if (this.readyState >= 2) return;
    this.readyState = 3;
    queueMicrotask(() => this.onclose?.({}));
  }
}

const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);
const last = () => bridge.registers[bridge.registers.length - 1];

let realWebSocket: unknown;
let connector: StpWebSocketsConnector;
let errors: string[];

beforeEach(() => {
  vi.useFakeTimers();
  realWebSocket = (globalThis as any).WebSocket;
  (globalThis as any).WebSocket = FakeSocket;
  Object.assign(bridge, { up: true, register: 'ok', hang: false, defaultSession: 'default-1' });
  bridge.sockets = [];
  bridge.attempts = [];
  bridge.registers = [];
  connector = new StpWebSocketsConnector('ws://bridge');
  errors = [];
  connector.onError = (m) => errors.push(m);
});

afterEach(async () => {
  await connector.disconnect(1);
  vi.useRealTimers();
  (globalThis as any).WebSocket = realWebSocket;
});

/** connect() as an application calls it, with the fake clock run so that it settles */
async function connect(session?: string): Promise<string | undefined> {
  const result = connector.connect('Svc', ['Foo'], 10, 'MACHINE', session);
  result.catch(() => {});
  await pass(0.01);
  return result;
}

describe('a lost connection is retried (STP-2120)', () => {
  it('comes back and registers again when the bridge returns late', async () => {
    await connect();
    bridge.drop();
    await pass(200);
    expect(connector.isConnected).toBe(false);

    bridge.up = true;
    await pass(60);

    expect(connector.isConnected).toBe(true);
    expect(bridge.registers.length).toBe(2);
    expect(last()).toMatchObject({ serviceName: 'Svc', solvables: ['Foo'], machineId: 'MACHINE' });
  });

  it('tries at once, then after 1, 2, 5, 10, 20, 40 s, then every 60 s', async () => {
    await connect();
    const lostAt = Date.now();
    bridge.attempts = [];
    bridge.drop();
    await pass(260);

    const seconds = bridge.attempts.map((t) => Math.round((t - lostAt) / 1000));
    expect(seconds).toEqual([0, 1, 3, 8, 18, 38, 78, 138, 198, 258]);
  });

  it('keeps retrying when Register is refused, and leaves no socket open behind', async () => {
    await connect();
    bridge.drop();
    bridge.up = true;
    bridge.register = 'refuse';
    await pass(10);
    expect(bridge.registers.length).toBeGreaterThan(2);
    expect(bridge.open.length).toBe(0);

    bridge.register = 'ok';
    await pass(60);

    expect(bridge.open.length).toBe(1);
    expect(connector.isConnected).toBe(true);
  });

  it('keeps retrying when Register is never answered', async () => {
    await connect();
    bridge.drop();
    bridge.up = true;
    bridge.register = 'silent';
    await pass(100);
    expect(bridge.open.length).toBeLessThanOrEqual(1);

    const unanswered = bridge.registers.length;
    bridge.register = 'ok';
    await pass(100);

    expect(bridge.registers.length).toBe(unanswered + 1);
    expect(bridge.open.length).toBe(1);
    expect(connector.sessionId).toBe('default-1');
  });

  it('keeps retrying when a connection attempt hangs, and closes the abandoned socket', async () => {
    await connect();
    bridge.drop();
    bridge.hang = true;
    await pass(100);
    expect(bridge.sockets.filter((s) => s.readyState === 0).length).toBeLessThanOrEqual(1);

    bridge.hang = false;
    bridge.up = true;
    await pass(100);

    expect(connector.isConnected).toBe(true);
  });
});

describe('what a lost connection reports (STP-2120)', () => {
  it('says so once per outage, not once per attempt', async () => {
    await connect();
    bridge.drop();
    await pass(300);
    expect(errors).toEqual([LOST]);

    bridge.up = true;
    await pass(60);
    expect(errors).toEqual([LOST]);

    bridge.drop();
    await pass(10);
    expect(errors).toEqual([LOST, LOST]);
  });

  it('says nothing when the attempt made at once succeeds', async () => {
    await connect();
    bridge.open[0].lose();
    await pass(1);

    expect(connector.isConnected).toBe(true);
    expect(errors).toEqual([]);
  });

  it('keeps retrying when the onError handler throws', async () => {
    await connect();
    connector.onError = () => {
      throw new Error('handler');
    };
    bridge.drop();
    await pass(5);
    bridge.up = true;
    await pass(60);

    expect(connector.isConnected).toBe(true);
  });
});

describe('disconnect() ends the retrying (STP-2120)', () => {
  it('while it waits', async () => {
    await connect();
    bridge.drop();
    await pass(5);
    await connector.disconnect(1);
    const made = bridge.attempts.length;

    bridge.up = true;
    await pass(300);

    expect(bridge.attempts.length).toBe(made);
    expect(connector.isConnected).toBe(false);
  });

  it.each(['connecting', 'registering'])('while an attempt is %s', async (stage) => {
    await connect();
    bridge.drop();
    await pass(0.5);
    bridge.up = true;
    if (stage === 'connecting') bridge.hang = true;
    else bridge.register = 'silent';
    await pass(1);
    const made = bridge.attempts.length;
    expect(bridge.sockets[made - 1].readyState).toBe(stage === 'connecting' ? 0 : 1);

    await connector.disconnect(1);
    await pass(300);

    expect(bridge.sockets.filter((s) => s.readyState < 2)).toEqual([]);
    expect(bridge.attempts.length).toBe(made);
  });
});

describe('connect() by the application during an outage (STP-2120)', () => {
  it('takes over when it succeeds', async () => {
    await connect();
    bridge.drop();
    await pass(5);
    bridge.up = true;

    await connect();
    const made = bridge.attempts.length;
    await pass(300);

    expect(bridge.attempts.length).toBe(made);
    expect(bridge.open.length).toBe(1);
  });

  it('retrying goes on when it fails', async () => {
    await connect();
    bridge.drop();
    await pass(5);

    await expect(connect()).rejects.toThrow(/Failed to connect/);
    bridge.up = true;
    await pass(60);

    expect(connector.isConnected).toBe(true);
    expect(bridge.open.length).toBe(1);
    expect(errors).toEqual([LOST]);
  });
});

describe('the session replayed after a lost connection (STP-2120)', () => {
  async function outage(newDefault: string) {
    bridge.drop();
    await pass(5);
    bridge.defaultSession = newDefault;
    bridge.up = true;
    await pass(60);
  }

  it.each([undefined, ''])('a client that named %o sends none and follows the new default', async (named) => {
    await connect(named);
    expect(connector.sessionId).toBe('default-1');

    await outage('default-2');

    expect(last().sessionId).toBeUndefined();
    expect(connector.sessionId).toBe('default-2');
  });

  it('a named session is replayed as named', async () => {
    await connect('mine');
    await outage('default-2');

    expect(last().sessionId).toBe('mine');
    expect(connector.sessionId).toBe('mine');
  });

  it('a session named while connected is the one replayed', async () => {
    await connect();
    await connect('later');
    await outage('default-2');

    expect(last().sessionId).toBe('later');
  });

  // Q1023: the public field keeps naming a session, as it did before STP-2120
  it('a session assigned to sessionId before connect() is named', async () => {
    connector.sessionId = 'assigned';
    expect(await connect()).toBe('assigned');
    expect(last().sessionId).toBe('assigned');

    await outage('default-2');

    expect(last().sessionId).toBe('assigned');
  });

  it('a session assigned to sessionId while connected is the one replayed', async () => {
    await connect();
    connector.sessionId = 'assigned';
    await outage('default-2');

    expect(last().sessionId).toBe('assigned');
  });

  it.each([undefined, ''])('assigning %o to sessionId drops the name', async (value) => {
    await connect('mine');
    connector.sessionId = value;
    await outage('default-2');

    expect(last().sessionId).toBeUndefined();
    expect(connector.sessionId).toBe('default-2');
  });

  it('a name stays across disconnect() and connect()', async () => {
    await connect('mine');
    await connector.disconnect(1);
    await connect();

    expect(last().sessionId).toBe('mine');
  });

  it('an unnamed client that connects again after disconnect() sends none', async () => {
    await connect();
    await connector.disconnect(1);
    bridge.defaultSession = 'default-2';

    expect(await connect()).toBe('default-2');
    expect(last().sessionId).toBeUndefined();
  });

  it.each([
    [undefined, undefined],
    ['mine', 'mine'],
  ])('registering again on a live connection, named %o, sends %o', async (named, sent) => {
    await connect(named);

    const updated = connector.updateSolvables(['Foo', 'Bar']);
    await pass(0.01);
    await updated;
    expect(last().sessionId).toBe(sent);

    await connect();
    expect(bridge.registers.length).toBe(3);
    expect(last().sessionId).toBe(sent);
  });
});

describe('a first connect() (STP-2120)', () => {
  it('that STP refused starts no retrying when the connection later drops', async () => {
    bridge.register = 'refuse';
    await expect(connect()).rejects.toThrow(/Failed to register/);
    const made = bridge.attempts.length;

    bridge.drop();
    bridge.up = true;
    await pass(300);

    expect(bridge.attempts.length).toBe(made);
    expect(errors).toEqual([]);
  });

  it('that succeeds only on connect() again is retried from then on', async () => {
    bridge.register = 'refuse';
    await expect(connect()).rejects.toThrow(/Failed to register/);
    bridge.register = 'ok';
    await connect();

    bridge.drop();
    await pass(5);
    bridge.up = true;
    await pass(60);

    expect(connector.isConnected).toBe(true);
  });

  it('called twice before either settles resolves both', async () => {
    const first = connector.connect('Svc', ['Foo'], 10);
    const second = connector.connect('Svc', ['Foo'], 10);
    first.catch(() => {});
    second.catch(() => {});
    await pass(0.01);

    await expect(first).resolves.toBe('default-1');
    await expect(second).resolves.toBe('default-1');
  });

  it('still under way at disconnect() leaves nothing connected', async () => {
    const result = connector.connect('Svc', ['Foo'], 10);
    result.catch(() => {});
    await connector.disconnect(1);
    await pass(20);

    await expect(result).rejects.toThrow(/Failed to connect/);
    expect(bridge.sockets.filter((s) => s.readyState < 2)).toEqual([]);
  });
});
