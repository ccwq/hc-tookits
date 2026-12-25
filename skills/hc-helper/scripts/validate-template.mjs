import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { args, exit, regularFile, required, runCli } from './cli.mjs';
import { checkConfig, fields } from './config-schema.mjs';

export function parseTemplate(text, name, { allowNonPortableCommand = false } = {}) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const end = lines.indexOf('---', 1);
  if (lines[0] !== '---' || end === -1) return { errors: ['文件必须以一对独立的 --- 行界定头部，不带 BOM。'] };
  const config = { name, body: lines.slice(end + 1).join('\n') };
  const seen = new Set();
  const errors = [];
  for (let i = 1; i < end; i++) {
    if (!lines[i].trim()) continue;
    const match = /^([a-z_]+):\s*(.*)$/.exec(lines[i]);
    if (!match || !fields.includes(match[1])) {
      errors.push(`第 ${i + 1} 行的头部字段无效或不受支持。`);
      continue;
    }
    const [, key, raw] = match;
    if (seen.has(key)) {
      errors.push(`第 ${i + 1} 行重复定义 ${key}。`);
      continue;
    }
    seen.add(key);
    const value = raw.trim();
    config[key] = key === 'paste_gap_ms' && /^\d+$/.test(value) ? Number(value) : value;
  }
  errors.push(...checkConfig(config, { allowNonPortableCommand }));
  return errors.length ? { errors } : { config, errors };
}

export async function validateFile(file) {
  const absolute = resolve(file);
  const filename = basename(absolute);
  if (!filename.endsWith('.md')) return { errors: ['模板扩展名必须为 .md。'] };
  await regularFile(absolute);
  return parseTemplate(await readFile(absolute, 'utf8'), filename.slice(0, -3));
}

await runCli(import.meta.url, async () => {
  const options = args({ file: { type: 'string' } });
  if (options.help) return '用法：node validate-template.mjs --file <模板.md>';
  const { errors } = await validateFile(required(options.file, '--file'));
  return { status: errors.length ? 'failed' : 'passed', errors, exitCode: errors.length ? exit.invalid : exit.ok };
});
