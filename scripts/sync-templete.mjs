#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { templateDir } from '../skills/hc-helper/scripts/detect-environment.mjs';
import { parseTemplate } from '../skills/hc-helper/scripts/validate-template.mjs';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const linkType = process.platform === 'win32' ? 'junction' : 'dir';
const stat = (file) => fs.lstatSync(file, { throwIfNoEntry: false });
const realpath = fs.realpathSync.native;

function inside(parent, child) {
  const rel = path.relative(parent, child);
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

function realDirectory(dir) {
  if (!stat(dir)?.isDirectory()) throw new Error(`需要实体目录：${dir}`);
  return realpath(dir);
}

// 同时记文件内容和空目录；不沿用目录里的链接，也不打印模板正文。
function inventory(dir, prefix = '') {
  const entries = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, name);
    const relative = `${prefix}${name}`;
    const info = stat(file);
    if (info?.isDirectory()) {
      entries.push([`${relative}/`, 'directory'], ...inventory(file, `${relative}/`));
    } else if (info?.isFile()) {
      entries.push([relative, createHash('sha256').update(fs.readFileSync(file)).digest('hex')]);
    } else {
      throw new Error(`无法安全备份或分发非普通文件：${file}`);
    }
  }
  return entries;
}

function readPlan(source, target) {
  const current = stat(target);
  if (current?.isSymbolicLink()) {
    if (fs.existsSync(target) && path.relative(source, realpath(target)) === '') {
      return { alreadyLinked: true, entries: null, backupOnly: [], different: [] };
    }
    throw new Error(`系统模板目录是其他链接或悬空链接，拒绝替换：${target}`);
  }
  if (current && !current.isDirectory()) throw new Error(`系统模板路径不是目录：${target}`);
  const sourceEntries = new Map(inventory(source));
  const entries = current ? inventory(target) : null;
  return {
    alreadyLinked: false,
    entries,
    backupOnly: (entries ?? []).filter(([name]) => !sourceEntries.has(name)).map(([name]) => name),
    different: (entries ?? []).filter(([name, value]) => sourceEntries.has(name) && value !== sourceEntries.get(name)).map(([name]) => name),
  };
}

function validateSourceTemplates(source) {
  const failures = [];
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md') || entry.name.toLowerCase() === 'readme.md') continue;
    const file = path.join(source, entry.name);
    const result = parseTemplate(fs.readFileSync(file, 'utf8'), path.basename(entry.name, '.md'));
    if (result.errors.length) failures.push(`${entry.name}: ${result.errors.join('；')}`);
  }
  if (failures.length) throw new Error(`模板静态校验失败：${failures.join('；')}`);
}

function backupDirectory(root, source, target) {
  const dir = path.join(root, '.backup');
  if (stat(dir) && !stat(dir).isDirectory()) throw new Error(`备份路径不是实体目录：${dir}`);
  if (inside(source, dir) || inside(target, dir) || inside(dir, target)) {
    throw new Error('备份目录不能与模板目录重叠。');
  }
  return dir;
}

function switchDirectory({ source, target, backup, entries, createLink }) {
  const parent = path.dirname(target);
  let stage;
  let staged;
  if (entries) {
    fs.mkdirSync(path.dirname(backup), { recursive: true });
    fs.mkdirSync(backup); // 同名备份存在即停止，不覆盖。
    fs.cpSync(target, backup, { recursive: true, force: false, errorOnExist: true });
    if (JSON.stringify(inventory(backup)) !== JSON.stringify(entries)) {
      throw new Error(`备份未通过核对；未切换，检查：${backup}`);
    }
    stage = fs.mkdtempSync(path.join(parent, '.templates-sync-'));
    staged = path.join(stage, 'previous');
  }

  let moved = false;
  let linked = false;
  try {
    if (staged) {
      // 留原目录在同卷，建链失败可直接改名恢复。
      fs.renameSync(target, staged);
      moved = true;
      if (JSON.stringify(inventory(staged)) !== JSON.stringify(entries)) throw new Error('备份期间原模板目录发生变化。');
    }
    createLink(source, target, linkType);
    linked = true;
    if (!stat(target)?.isSymbolicLink() || path.relative(source, realpath(target)) !== '') {
      throw new Error('已建链接未通过目标核对。');
    }
  } catch (error) {
    try {
      if (linked && stat(target)?.isSymbolicLink() && path.relative(source, realpath(target)) === '') fs.unlinkSync(target);
      if (moved) {
        if (stat(target)) throw new Error(`目标路径已被占用：${target}`);
        fs.renameSync(staged, target);
      }
      if (stage) fs.rmdirSync(stage);
    } catch (restoreError) {
      throw new Error(`切换失败：${error.message}；无法完整恢复：${restoreError.message}；原目录暂存：${moved ? staged : '无'}；备份：${backup ?? '无'}`);
    }
    throw new Error(`切换失败：${error.message}；${moved ? '已恢复原目录；' : ''}备份：${backup ?? '无'}`);
  }

  if (stage) {
    try {
      if (JSON.stringify(inventory(staged)) !== JSON.stringify(entries)) throw new Error('切换后旧目录内容有变。');
      fs.rmSync(staged, { recursive: true });
      fs.rmdirSync(stage);
    } catch (error) {
      return `链接已建立；未能清理暂存目录 ${stage}：${error.message}`;
    }
  }
  return null;
}

export function syncTemplates({ root = REPO_ROOT, target = templateDir(), write = false, createLink = fs.symlinkSync } = {}) {
  if (!target || !path.isAbsolute(target)) throw new Error('无法确定 Herdr 模板目录；检查 XDG_CONFIG_HOME 或 APPDATA。');
  root = realDirectory(path.resolve(root));
  const source = realDirectory(path.join(root, 'templates'));
  target = path.join(realDirectory(path.dirname(target)), path.basename(target));
  if (inside(source, target) || inside(target, source)) throw new Error('源与目标目录不能相同或互相包含。');
  validateSourceTemplates(source);

  const run = () => {
    const { alreadyLinked, entries, backupOnly, different } = readPlan(source, target);
    const backupRoot = entries ? backupDirectory(root, source, target) : null;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backup = backupRoot ? path.join(backupRoot, `tpl-${timestamp}`) : null;
    const report = { source, target, linkType, backup, backupOnly, different };
    if (alreadyLinked) return { status: 'already-linked', ...report };
    if (!write) return { status: 'preview', ...report };
    const warning = switchDirectory({ source, target, backup, entries, createLink });
    return { status: 'linked', ...report, ...(warning && { warning }) };
  };

  if (!write) return run();
  // 只锁写入；锁已存在时不碰现有目录和备份。
  const lock = path.join(path.dirname(target), '.templates-sync.lock');
  fs.mkdirSync(lock);
  try {
    return run();
  } finally {
    fs.rmdirSync(lock);
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { values } = parseArgs({ options: { write: { type: 'boolean' }, help: { type: 'boolean' } } });
    if (values.help) console.log('用法：npm run sync-templete [-- --write]（默认只预览）');
    else console.log(JSON.stringify(syncTemplates({ write: values.write }), null, 2));
  } catch (error) {
    console.error(`错误：${error.message}`);
    process.exitCode = 1;
  }
}
