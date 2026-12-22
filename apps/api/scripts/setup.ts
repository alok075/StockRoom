import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { stdin, stdout } from 'node:process';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/access.js';

const db = new PrismaClient();
let hidden = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: stdin, output, terminal: true, historySize: 0 });
async function ask(label: string) {
  const value = (await rl.question(label + ': ')).trim();
  if (!value || value.length > 254) throw new Error('Enter 1 to 254 characters');
  return value;
}

try {
  if (!stdin.isTTY || !['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL!).hostname)) {
    throw new Error('Requires a local terminal and local database');
  }
  if (await db.company.count()) throw new Error('Setup only runs on an empty installation');
  const name = await ask('Company name');
  const siteName = await ask('First site name');
  const login = (await ask('Administrator login')).toLowerCase();
  stdout.write('Password (15 to 256 characters, hidden): ');
  hidden = true;
  const password = await rl.question('');
  stdout.write('\nConfirm password: ');
  if (password !== await rl.question('')) throw new Error('Passwords differ');
  const passwordHash = await hashPassword(password);
  await db.$transaction(async tx => {
    if (await tx.company.count()) throw new Error('Installation already initialized');
    const { id: companyId } = await tx.company.create({ data: { name } });
    const site = await tx.site.create({ data: { companyId, name: siteName } });
    const role = await tx.staffRole.create({ data: {
      companyId, name: 'Administrator', permissions: ['users:read', 'users:manage', 'stock:write', 'receiving'],
    } });
    await tx.employee.create({ data: {
      companyId, roleId: role.id, login, passwordHash,
      sites: { create: { site: { connect: { id: site.id } } } },
    } });
  }, { isolationLevel: 'Serializable' });
  stdout.write('\nCreated company, site and administrator.\n');
} catch (error) {
  console.error('\n' + (error instanceof Error && error.constructor === Error ? error.message : 'Setup failed'));
  process.exitCode = 1;
} finally {
  rl.close();
  await db.$disconnect();
}
