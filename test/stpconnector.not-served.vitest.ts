import { describe, it, expect, afterEach } from 'vitest';
import { WebSocket as MockWebSocket, Server } from 'mock-socket';
import * as sdk from '../src/index.ts';

declare const global: any;
global.WebSocket = MockWebSocket as unknown as WebSocket;

const { StpWebSocketsConnector, StpRecognizer } = sdk;
const NotServed = (sdk as any).StpMethodNotServedError;
const Refusal = (sdk as any).StpRefusalError;

/** The text the contract gives for a method an engine does not dispatch */
const noHandler = (method: string) => `No handler for method '${method}' - the WebSocketsBridge does not dispatch it`;
const NO_ANSWER = Symbol('no answer');

let port = 22410;
let server: Server | undefined;
afterEach(() => server?.stop());

/** A recognizer connected to a fake STP that refuses every request but Register with `result`, or never answers */
async function against(result: unknown) {
  const url = `ws://localhost:${port++}`;
  server = new Server(url);
  server.on('connection', (socket: any) => {
    socket.on('message', (data: any) => {
      const msg = JSON.parse(data);
      const register = JSON.parse(msg.params.jsonRequest).method === 'Register';
      if (!register && result === NO_ANSWER) return;
      socket.send(JSON.stringify({
        method: 'RequestResponse',
        params: { cookie: msg.params.cookie, success: register, result: register ? 'session-1' : result },
      }));
    });
  });
  const connector = new StpWebSocketsConnector(url);
  await connector.connect('ServiceName', []);
  return { connector, stp: new StpRecognizer(connector) as any };
}

const rejection = (p: Promise<unknown>) =>
  p.then(() => { throw new Error('the request should not have resolved'); }, (e) => e);

describe('a method an older STP does not serve (STP-2103)', () => {
  it('names the method and the release when STP says it has no handler', async () => {
    const { stp } = await against(noHandler('GetNaming'));
    const e = await rejection(stp.getNaming());
    expect(e.message).toMatch(/^This STP does not serve GetNaming\. STP 5\.12\.1 is the first release that does\./);
    expect(e.message).toContain(noHandler('GetNaming'));
    expect(e).toBeInstanceOf(NotServed);
    expect(e).toBeInstanceOf(Refusal);
    expect([e.name, e.method, e.firstRelease, e.engineReason]).toEqual(
      ['StpMethodNotServedError', 'GetNaming', '5.12.1', noHandler('GetNaming')]);
  });

  it('says so when no public text gives the release', async () => {
    const { connector } = await against(noHandler('AddCoa'));
    const e = await rejection(connector.request('{"method":"AddCoa","params":{}}'));
    expect(e.message).toMatch(/^This STP does not serve AddCoa\. The first STP release that does is not documented\./);
    expect(e).toBeInstanceOf(NotServed);
    expect(e.firstRelease).toBeUndefined();
  });

  it('words it as the likely cause when STP gives no reason', async () => {
    const { stp } = await against(null);
    const e = await rejection(stp.getTaskHistory());
    expect(e.message).toMatch(/^STP refused the request and gave no reason\. The usual cause is/);
    expect(e.message).toMatch(/The method is GetTaskHistory; STP 5\.12 is the first release that serves it\.$/);
    expect(e).toBeInstanceOf(NotServed);
    expect(e.engineReason).toBeUndefined();
  });

  it('leaves any other refusal as STP worded it', async () => {
    const { stp } = await against('no plan is loaded');
    const e = await rejection(stp.getNaming());
    expect(e.message).toBe('no plan is loaded');
    expect(e).toBeInstanceOf(Refusal);
    expect(e).not.toBeInstanceOf(NotServed);
    expect(e.method).toBe('GetNaming');
  });

  it('does not blame the called method when STP has no handler for another one', async () => {
    const { stp } = await against(noHandler('SomethingElse'));
    const e = await rejection(stp.getNaming());
    expect(e.message).toBe(noHandler('SomethingElse'));
    expect(e).not.toBeInstanceOf(NotServed);
  });

  it('names the method and the release when STP never answers', async () => {
    const { stp } = await against(NO_ANSWER);
    const e = await rejection(stp.getNaming(0.02));
    expect(e.message).toBe(
      'Operation timed out: STP did not answer GetNaming. STP 5.12.1 is the first release that serves it.');
  });

  it('names only the method on a timeout when the release is not documented', async () => {
    const { connector } = await against(NO_ANSWER);
    const e = await rejection(connector.request('{"method":"AddCoa","params":{}}', 0.02));
    expect(e.message).toBe('Operation timed out: STP did not answer AddCoa.');
  });

  it('sees publishNaming refused by an older STP as not served, not as a publish result', async () => {
    const { stp } = await against(null);
    const target = { schema: 1, word_lists: [], rows: [], registrations: [] };
    await expect(stp.publishNaming(target, 'global')).rejects.toBeInstanceOf(NotServed);
  });
});
