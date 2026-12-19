import dotenv from 'dotenv';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(currentDir, '..');
const repoRoot = path.resolve(apiRoot, '../..');

dotenv.config({ path: path.join(repoRoot, '.env') });
dotenv.config({ path: path.join(apiRoot, '.env') });

const require = createRequire(import.meta.url);
const prismaEntry = require.resolve('prisma/build/index.js');

const result = spawnSync(
  process.execPath,
  [prismaEntry, ...process.argv.slice(2)],
  {
    cwd: apiRoot,
    stdio: 'inherit',
    env: process.env,
  }
);

process.exit(result.status ?? 1);
