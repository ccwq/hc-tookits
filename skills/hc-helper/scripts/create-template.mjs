import { constants } from 'node:fs';
import { copyFile, link, mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { args, configInput, existingFile, exit, resolvedFile, required, runCli, UserError } from './cli.mjs';
import { checkConfig, nonPortableCommand, nonPortableCommandWarning, renderTemplate } from './config-schema.mjs';
import { parseTemplate } from './validate-template.mjs';

function sameRevision(a, b) {
  return b && a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
}

export async function createTemplate(config, { dir, write = false, overwrite = false, allowNonPortableCommand = false } = {}) {
  const errors = checkConfig(config, { allowNonPortableCommand });
  if (errors.length) return { status: 'failed', errors, exitCode: exit.invalid };
  if (overwrite && !write) throw new UserError('--overwrite 需要 --write。');
  const warnings = allowNonPortableCommand && nonPortableCommand(config.command) ? [nonPortableCommandWarning] : [];
  const content = renderTemplate(config);
  const rendered = parseTemplate(content, config.name, { allowNonPortableCommand });
  if (rendered.errors.length) return { status: 'failed', errors: rendered.errors, exitCode: exit.invalid };
  const destination = dir ? resolve(dir, `${config.name}.md`) : null;
  if (!write) return { status: 'preview', file: destination, content, ...(warnings.length && { warnings }) };
  required(dir, '--out-dir');
  await mkdir(resolve(dir), { recursive: true });
  const file = await resolvedFile(destination);
  const previous = await existingFile(file);
  if (previous && !overwrite) throw new UserError(`同名模板已存在，未改动：${file}`, exit.io);
  if (!previous && overwrite) throw new UserError('待覆盖的原模板已不存在；请重新确认目标。', exit.io);

  const nonce = randomUUID();
  const staging = join(dirname(file), `.${config.name}-${nonce}.tmp`);
  let backup = null;
  let staged = false;
  let published = false;
  let failure = null;
  try {
    await writeFile(staging, '', { flag: 'wx', mode: 0o600 });
    staged = true;
    await writeFile(staging, content, { mode: 0o600 });
    if (previous) {
      const backupFile = `${file}.${nonce}.bak`;
      await copyFile(file, backupFile, constants.COPYFILE_EXCL);
      backup = backupFile;
      if (!sameRevision(previous, await existingFile(file))) {
        throw new UserError('原模板在备份期间发生变化，未覆盖。', exit.io);
      }
      await rename(staging, file);
      staged = false;
    } else {
      // 发布完整文件，且在目标被并发创建时，操作系统会拒绝而不是覆盖。
      await link(staging, file);
    }
    published = true;
  } catch (error) {
    failure = error instanceof UserError ? error.message
      : error.code === 'EEXIST' ? '目标已存在，未覆盖。' : `写入失败（${error.code ?? error.name}）。`;
  }
  let cleanup = null;
  if (staged) {
    try { await unlink(staging); } catch (error) {
      cleanup = { file: staging, error: error.code ?? error.name };
    }
  }
  return {
    status: published ? 'created' : 'failed', file, backup,
    ...(warnings.length && { warnings }),
    ...(failure && { reason: failure }), ...(cleanup && { cleanup }),
    exitCode: !published || cleanup ? exit.io : exit.ok,
  };
}

await runCli(import.meta.url, async () => {
  const options = args({
    config: { type: 'string' }, 'out-dir': { type: 'string' },
    write: { type: 'boolean' }, overwrite: { type: 'boolean' },
    'allow-nonportable-command': { type: 'boolean' },
  });
  if (options.help) return '用法：node create-template.mjs --config <配置.json|-> [--out-dir <目录>] [--write [--overwrite]] [--allow-nonportable-command]';
  return createTemplate(await configInput(options.config), {
    dir: options['out-dir'], write: options.write, overwrite: options.overwrite,
    allowNonPortableCommand: options['allow-nonportable-command'],
  });
});
