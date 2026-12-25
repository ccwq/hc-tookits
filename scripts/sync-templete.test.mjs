import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { syncTemplates } from './sync-templete.mjs';

function fixture(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-sync-templete-'));
  t.diagnostic(`临时测试目录：${temp}`);
  t.after(() => fs.rmSync(temp, { recursive: true }));
  const root = path.join(temp, 'repo');
  const source = path.join(root, 'templates');
  const target = path.join(temp, 'herdr-core', 'templates');
  fs.mkdirSync(source, { recursive: true });
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(source, 'pi.md'), '---\ncommand: pi\n---\nrepository\n');
  fs.writeFileSync(path.join(source, 'README.md'), 'docs');
  fs.writeFileSync(path.join(target, 'pi.md'), 'old');
  fs.writeFileSync(path.join(target, 'only.md'), 'keep in backup');
  return { root, source, target };
}

// Given 目标有独有模板和不同版本；When 只预览；Then 列清差异而不写任何目录。
test('preview reports differences without writes', (t) => {
  const options = fixture(t);
  const report = syncTemplates(options);
  assert.equal(report.status, 'preview');
  assert.deepEqual(report.backupOnly, ['only.md']);
  assert.deepEqual(report.different, ['pi.md']);
  assert.equal(fs.existsSync(path.dirname(report.backup)), false);
  assert.deepEqual(fs.readdirSync(path.dirname(options.target)), ['templates']);
  assert.equal(fs.lstatSync(options.target).isDirectory(), true);
});

// Given 系统有旧目录；When 明确切换并重跑；Then 原内容进备份，新内容通过目录链接读取，重跑不再备份。
test('backs up, links, and is idempotent', (t) => {
  const options = fixture(t);
  fs.mkdirSync(path.join(options.target, 'empty'));
  const report = syncTemplates({ ...options, write: true });
  assert.equal(report.status, 'linked');
  assert.equal(report.warning, undefined);
  assert.equal(fs.lstatSync(options.target).isSymbolicLink(), true);
  assert.equal(fs.realpathSync.native(options.target), fs.realpathSync.native(options.source));
  assert.equal(fs.readFileSync(path.join(report.backup, 'pi.md'), 'utf8'), 'old');
  assert.equal(fs.readFileSync(path.join(report.backup, 'only.md'), 'utf8'), 'keep in backup');
  assert.equal(fs.statSync(path.join(report.backup, 'empty')).isDirectory(), true);
  assert.equal(fs.existsSync(path.join(options.target, 'only.md')), false);
  assert.equal(fs.readFileSync(path.join(options.target, 'README.md'), 'utf8'), 'docs');
  const second = syncTemplates({ ...options, write: true });
  assert.equal(second.status, 'already-linked');
  assert.equal(second.backup, null);
  assert.deepEqual(fs.readdirSync(path.dirname(report.backup)), [path.basename(report.backup)]);
  assert.deepEqual(fs.readdirSync(path.dirname(options.target)), ['templates']);
});

// Given 备份已核对；When 建链失败；Then 恢复原目录，保留备份，不留暂存或锁。
test('restores original directory if link creation fails', (t) => {
  const options = fixture(t);
  assert.throws(() => syncTemplates({ ...options, write: true, createLink() { throw new Error('injected'); } }), /已恢复原目录/);
  assert.equal(fs.lstatSync(options.target).isDirectory(), true);
  assert.equal(fs.readFileSync(path.join(options.target, 'pi.md'), 'utf8'), 'old');
  assert.equal(fs.readdirSync(path.join(options.root, '.backup')).length, 1);
  assert.deepEqual(fs.readdirSync(path.dirname(options.target)), ['templates']);
});

// Given 源目录包含未知头部字段；When 尝试写入系统模板目录；Then 在创建备份或目录链接前拒绝整次导出。
test('rejects invalid source templates before linking', (t) => {
  const options = fixture(t);
  fs.writeFileSync(path.join(options.source, 'bad.md'), '---\nname: bad\ncommand: claude\n---\n非法模板\n');
  assert.throws(
    () => syncTemplates({ ...options, write: true }),
    /模板静态校验失败/,
  );
  assert.equal(fs.lstatSync(options.target).isDirectory(), true);
  assert.equal(fs.existsSync(path.join(options.root, '.backup')), false);
});

// Given 备份路径已被普通文件占用；When 尝试切换；Then 原系统目录保持不变。
test('does not move the target when backup is unavailable', (t) => {
  const options = fixture(t);
  fs.writeFileSync(path.join(options.root, '.backup'), 'occupied');
  assert.throws(() => syncTemplates({ ...options, write: true }), /备份路径不是实体目录/);
  assert.equal(fs.lstatSync(options.target).isDirectory(), true);
  assert.equal(fs.readFileSync(path.join(options.target, 'only.md'), 'utf8'), 'keep in backup');
});

// Given 系统路径指向其他模板目录；When 尝试切换；Then 保留该链接及其目标，不建备份。
test('never replaces an unrelated directory link', (t) => {
  const options = fixture(t);
  const other = path.join(path.dirname(options.target), 'other');
  fs.renameSync(options.target, other);
  fs.symlinkSync(other, options.target, process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => syncTemplates({ ...options, write: true }), /拒绝替换/);
  assert.equal(fs.realpathSync.native(options.target), fs.realpathSync.native(other));
  assert.equal(fs.existsSync(path.join(options.root, '.backup')), false);
});
