import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = fileURLToPath(new URL('../tests/', import.meta.url));
const tests = readdirSync(testDir).filter((entry) => entry.endsWith('.test.mjs')).sort().map((entry) => join(testDir, entry));
if (!tests.length) throw new Error('没有夹具测试文件。');
const result = spawnSync(process.execPath, ['--test', ...tests], { stdio: 'inherit', timeout: 120_000 });
if (result.error) console.error(`夹具测试无法完成（${result.error.code ?? result.error.name}）。`);
process.exitCode = result.status ?? 1;
