// The commands beyond the simulator's own. Each has a screen that does the same.
import { readConfig, removeServer, savePassword, saveServer, useServer } from './config.mjs';
import { Session, askHidden, withConnection } from './session.mjs';

export const session = new Session();
const RUN = {
  async 'server add'(o) {
    const server = { name: o.name, host: o.host, port: o.port, user: o.user, start: o.startDatabase, sslmode: o.encryption };
    if (o.savePassword) session.setPassword(server, process.env.PGPASSWORD || await askHidden(`Password of ${o.user} on ${o.host}: `));
    const hello = await withConnection(session, server, '', () => session.greet(server));
    if (o.savePassword) savePassword(server, (await session.open(server)).password);
    saveServer(server);
    console.log(`Saved ${o.name}: PostgreSQL ${hello.version}, answers in ${hello.ms} ms.${o.savePassword ? ' The password is in your PostgreSQL password file.' : ''}`);
  },
  'server list'() {
    const { servers, current } = readConfig();
    if (!servers.length) console.log('No servers yet. Add one: casa-alameda server add <name> --host <address> --user <user>');
    for (const s of servers) console.log(`${s.name === current ? '*' : ' '} ${s.name.padEnd(20)} ${s.user}@${s.host}:${s.port ?? 5432}`);
  },
  'server use'(o) { useServer(o.name); console.log(`Now using ${o.name}.`); },
  'server remove'(o) { removeServer(o.name); console.log(`Forgot ${o.name}. Its databases are still there.`); },
};
export const has = (command) => Object.hasOwn(RUN, command);
export const runCommand = async (opts) => (await RUN[opts.command](opts)) ?? 0;
