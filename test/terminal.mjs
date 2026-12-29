// A terminal for tests: draws an element, sends keys and gives back what is on the screen.
import { EventEmitter } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import { render } from 'ink';

export const KEY = { up: '\u001b[A', down: '\u001b[B', left: '\u001b[D', right: '\u001b[C', enter: '\r', escape: '\u001b', tab: '\t', back: '\u007f', ctrlC: '\u0003' };
export function terminal(element, { columns = 90, rows = 40 } = {}) {
  const stdout = Object.assign(new EventEmitter(), { columns, rows, isTTY: true, frame: '', write(text, ...rest) { if (stripVTControlCharacters(text).trim()) stdout.frame = text; const done = rest.at(-1); if (typeof done === 'function') setImmediate(done); return true; } });
  const waiting = [];
  const stdin = Object.assign(new EventEmitter(), { isTTY: true, setEncoding() {}, setRawMode() {}, resume() {}, pause() {}, ref() {}, unref() {}, read: () => waiting.shift() ?? null });
  const app = render(element, { stdout, stderr: stdout, stdin, debug: true, exitOnCtrlC: false, patchConsole: false, interactive: true });
  const screen = () => stripVTControlCharacters(stdout.frame);
  return {
    screen, close: () => app.unmount(), ended: app.waitUntilExit(),
    async press(...keys) { for (const k of keys) { waiting.push(k); stdin.emit('readable'); await sleep(k === KEY.escape ? 60 : 15); } },
    /** Waits until the screen fits `pattern`, and gives it back. */
    async see(pattern, seconds = 10) {
      for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(20)) if (pattern.test(screen())) return screen();
      throw new Error(`${pattern} was not on the screen:\n${screen()}`);
    },
  };
}
