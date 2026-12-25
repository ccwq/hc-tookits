import { lstat, readFile, realpath } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const exit = { ok: 0, invalid: 2, io: 3, hc: 4, run: 5 };

export class UserError extends Error {
  constructor(message, code = exit.invalid) {
    super(message);
    this.code = code;
  }
}

export function args(options, argv = process.argv.slice(2)) {
  return parseArgs({ args: argv, options: { ...options, help: { type: 'boolean', short: 'h' } } }).values;
}

export function required(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw new UserError(`需要 ${name}。`);
  return value;
}

export async function runCli(url, main) {
  if (!process.argv[1] || await realpath(process.argv[1]).catch(() => '') !== fileURLToPath(url)) return;
  try {
    const result = await main();
    if (typeof result === 'string') console.log(result);
    else {
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.exitCode ?? exit.ok;
    }
  } catch (error) {
    // 未预料的错误只给错误类型。参数、路径和配置可能包含敏感值。
    const exitCode = error instanceof UserError ? error.code : error.code?.startsWith('ERR_PARSE_ARGS') ? exit.invalid : exit.io;
    console.log(JSON.stringify({
      status: 'failed', exitCode,
      reason: error instanceof UserError ? error.message : `操作失败（${error.code ?? error.name}）。`,
    }));
    process.exitCode = exitCode;
  }
}

export async function configInput(file) {
  required(file, '--config');
  const data = file === '-'
    ? await (async () => {
      process.stdin.setEncoding('utf8');
      let input = '';
      for await (const chunk of process.stdin) {
        input += chunk;
        if (input.length > 1024 * 1024) throw new UserError('配置超过 1 MiB。');
      }
      return input;
    })()
    : await readFile(file, 'utf8');
  try {
    return JSON.parse(data.replace(/^﻿/, ''));
  } catch {
    throw new UserError('配置不是有效的 JSON。');
  }
}

export async function regularFile(file) {
  const stat = await lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new UserError('目标必须是普通文件，不接受链接。', exit.io);
  return stat;
}

export async function existingFile(file) {
  try {
    return await regularFile(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function resolvedFile(file) {
  const absolute = resolve(file);
  return resolve(await realpath(dirname(absolute)), basename(absolute));
}
