import { spawnSync } from 'node:child_process';

/** Copies with the program of the desktop; without one, through the terminal, which not every terminal allows. */
export function copy(text) {
  const programs = process.platform === 'darwin' ? [['pbcopy']] : [...(process.env.WAYLAND_DISPLAY ? [['wl-copy']] : []), ...(process.env.DISPLAY ? [['xclip', '-selection', 'clipboard'], ['xsel', '-ib']] : [])];
  for (const [program, ...args] of programs) if (spawnSync(program, args, { input: text, stdio: ['pipe', 'ignore', 'ignore'], timeout: 2000 }).status === 0) return 'Copied.';
  process.stdout.write(`\u001b]52;c;${Buffer.from(text).toString('base64')}\u0007`);
  return 'Sent to the clipboard of your terminal. Press s to see it if that did not work.';
}
