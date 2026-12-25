import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';

const CLI = path.resolve(__dirname, '../../vault-intelligence.js');

// The real `watch` command against a real directory: chokidar 4 silently
// ignored the former glob pattern, so only an end-to-end test notices.
describe('watch (filesystem)', () => {
  let dir, child, log = '';
  const env = () => ({ ...process.env, VAULT_PATH: dir, VAULT_INTEL_DB: path.join(dir, '.index.db'), VAULT_SOURCE: 'filesystem' });
  const until = async (check, what) => {
    for (const end = Date.now() + 8000; Date.now() < end; await new Promise(r => setTimeout(r, 100))) if (check()) return;
    throw new Error(`timed out: ${what}\n${log}`);
  };
  const search = (word) => {
    const Database = require('better-sqlite3');
    const db = new Database(path.join(dir, '.index.db'), { readonly: true });
    try { return db.prepare('SELECT note_id FROM notes_fts WHERE notes_fts MATCH ?').all(word).map(r => r.note_id); } finally { db.close(); }
  };

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-watch-'));
    fs.mkdirSync(path.join(dir, '.obsidian'));
    child = spawn(process.execPath, [CLI, 'watch'], { cwd: dir, env: env() });
    child.stdout.on('data', d => { log += d; });
    child.stderr.on('data', d => { log += d; });
    await until(() => log.includes('Watching'), 'start');
    await new Promise(r => setTimeout(r, 800));
  });
  afterAll(() => { child?.kill(); });

  it('indexes new and changed notes including full-text search, and nothing else', async () => {
    const note = path.join(dir, 'note.md');
    fs.writeFileSync(path.join(dir, '.obsidian', 'hidden.md'), 'zucchini');
    fs.writeFileSync(path.join(dir, 'image.png'), 'zucchini');
    fs.writeFileSync(note, '# Note\nzucchini');
    await until(() => log.includes('[ADD] note.md'), 'add');
    expect(search('zucchini')).toEqual(['note.md']);
    fs.writeFileSync(note, '# Note\nkohlrabi and more');
    await until(() => log.includes('[UPDATE] note.md'), 'change');
    expect(search('kohlrabi')).toEqual(['note.md']);
    expect(search('zucchini')).toEqual([]);
  }, 20000);
});
