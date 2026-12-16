import { basename, resolve } from 'node:path';
import { args, exit, required, resolvedFile, runCli } from './cli.mjs';
import { hcCall, inHc, templateDir } from './detect-environment.mjs';
import { validateFile } from './validate-template.mjs';

export async function verifyHc(file, { env = process.env, call = hcCall } = {}) {
  const make = (status, reason, details = {}, exitCode = exit.ok) => ({ status, reason, ...details, exitCode });
  const { errors, config } = await validateFile(file);
  if (errors.length) return make('failed', 'invalid-template', { errors }, exit.invalid);
  if (!inHc(env)) return make('skipped', 'outside-hc');

  const dir = templateDir(env);
  const absolute = await resolvedFile(file);
  const expected = dir && await resolvedFile(resolve(dir, basename(absolute))).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!expected || absolute !== expected) return make('skipped', 'not-in-local-template-dir', { templateDir: dir });

  const result = call(['templates', '--json'], { env });
  if (result.code !== 0 || result.error) {
    return make('failed', 'hc-command-failed', { code: result.code, error: result.error }, exit.hc);
  }
  let resultList;
  try { resultList = JSON.parse(result.stdout)?.templates; } catch { /* 保留错误类别，不回显输出。 */ }
  if (!Array.isArray(resultList) || !resultList.every((item) => item && typeof item.name === 'string')) {
    return make('failed', 'unrecognized-hc-output', {}, exit.hc);
  }
  const matches = resultList.filter((item) => item.name === config.name);
  if (matches.length !== 1) return make('failed', 'template-not-uniquely-listed', { name: config.name }, exit.hc);
  const entry = matches[0];
  if (entry.error) return make('failed', 'listed-template-unusable', { name: config.name }, exit.hc);
  if (entry.command !== config.command) return make('failed', 'different-listed-command', { name: config.name }, exit.hc);
  if (config.description && entry.description !== config.description) {
    return make('failed', 'different-listed-description', { name: config.name }, exit.hc);
  }
  if (typeof entry.path === 'string') {
    const listed = await resolvedFile(entry.path).catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (listed !== absolute) return make('failed', 'different-listed-file', { name: config.name }, exit.hc);
  }
  return make('passed', 'template-listed', { name: config.name, file: absolute });
}

await runCli(import.meta.url, async () => {
  const options = args({ file: { type: 'string' } });
  if (options.help) return '用法：node verify-hc.mjs --file <模板.md>（只读，不启动）';
  return verifyHc(required(options.file, '--file'));
});
