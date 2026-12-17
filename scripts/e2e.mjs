import { _electron as electron, expect } from '@playwright/test';
import { mkdtemp, mkdir, copyFile, writeFile, rm, stat, realpath } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '..');
const fixtures = path.join(root, 'artifacts/semantic-fixtures');
await mkdir(fixtures, { recursive: true });
const fixtureSources = {
  'dog.jpg': 'https://raw.githubusercontent.com/pytorch/hub/master/images/dog.jpg',
  'cats.jpg': 'http://images.cocodataset.org/val2017/000000039769.jpg',
};
for (const [name, url] of Object.entries(fixtureSources)) {
  if (!existsSync(path.join(fixtures, name))) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Fixture download failed: ${name}`);
    await writeFile(path.join(fixtures, name), Buffer.from(await response.arrayBuffer()));
  }
}
const temp = await mkdtemp(path.join(os.tmpdir(), 'shotcheck-e2e-'));
const photos = path.join(await realpath(temp), 'Demo shoot');
await mkdir(path.join(photos, 'nested'), { recursive: true });
await copyFile(path.join(fixtures, 'dog.jpg'), path.join(photos, 'dog.jpg'));
await copyFile(path.join(fixtures, 'cats.jpg'), path.join(photos, 'nested/cats.jpg'));
const env = {
  ...process.env, SHOTCHECK_MANAGED_BACKEND: '1', SHOTCHECK_BUILT_RENDERER: '1',
  SHOTCHECK_DATA_DIR: path.join(temp, 'state'), HF_HUB_OFFLINE: '1',
  SHOTCHECK_MODEL_PATH: path.join(root, 'build/models/open_clip_model.safetensors'),
};
let app;
let connection;
async function launch() {
  app = await electron.launch({
    ...(process.env.SHOTCHECK_TEST_EXECUTABLE ? { executablePath: process.env.SHOTCHECK_TEST_EXECUTABLE, args: [] } : { args: [path.join(root, 'apps/desktop')] }),
    env, timeout: 90000,
  });
  const page = await app.firstWindow({ timeout: 90000 });
  page.on('pageerror', error => { throw error; });
  await expect(page.getByTestId('health')).toHaveText('Local engine connected', { timeout: 15000 });
  connection = await page.evaluate(() => window.shotcheck.getBackendConfig());
  assert.match(connection.baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal((await fetch(`${connection.baseUrl}/api/libraries`)).status, 401);
  return page;
}
async function api(route, init) {
  const response = await fetch(`${connection.baseUrl}${route}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${connection.token}` } });
  assert.ok(response.ok, await response.clone().text());
  return response.status === 204 ? null : response.json();
}
async function runIndex(page, libraryId) {
  const previous = (await api(`/api/libraries/${libraryId}`)).latest_job_id;
  await page.getByRole('button', { name: 'Reindex', exact: true }).click();
  await expect.poll(async () => (await api(`/api/libraries/${libraryId}`)).latest_job_id).not.toBe(previous);
  const id = (await api(`/api/libraries/${libraryId}`)).latest_job_id;
  await expect.poll(async () => ['completed', 'failed', 'cancelled'].includes((await api(`/api/index-jobs/${id}`)).status), { timeout: 90000 }).toBe(true);
  const job = await api(`/api/index-jobs/${id}`);
  assert.equal(job.status, 'completed', JSON.stringify(job));
  await expect(page.getByText('Indexing completed', { exact: true })).toBeVisible();
  return api(`/api/index-jobs/${id}`);
}
try {
  let page = await launch();
  const preferences = await app.evaluate(({ BrowserWindow }) => {
    const prefs = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
    return { sandbox: prefs.sandbox, contextIsolation: prefs.contextIsolation, nodeIntegration: prefs.nodeIntegration };
  });
  assert.deepEqual(preferences, { sandbox: true, contextIsolation: true, nodeIntegration: false });
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
  // Stub OS interactions at their native boundary; exercise real preload and IPC handlers.
  await app.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }); }, photos);
  await page.getByRole('button', { name: '+ Add Library' }).click();
  await page.getByRole('heading', { name: 'Demo shoot' }).click();
  const libraryId = (await api('/api/libraries'))[0].id;
  assert.equal((await runIndex(page, libraryId)).indexed_files, 2);
  await page.getByLabel('Describe a photo').fill('a fluffy white dog');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'closest photos' })).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.photo-card').first()).toHaveAttribute('aria-label', 'Preview dog.jpg');
  await page.locator('.photo-card').first().click();
  await expect(page.getByRole('dialog').locator('img')).toBeVisible();
  await app.evaluate(({ shell }) => { shell.showItemInFolder = file => { globalThis.revealedPhoto = file; }; });
  await page.getByRole('button', { name: 'Reveal in Finder' }).click();
  await expect.poll(() => app.evaluate(() => globalThis.revealedPhoto)).toBe(path.join(photos, 'dog.jpg'));
  await page.screenshot({ path: path.join(root, 'artifacts/e2e-preview.png') });
  await page.getByRole('button', { name: 'Close preview' }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(root, 'artifacts/e2e-gallery.png'), fullPage: true });
  await page.getByLabel('Search by').selectOption('filename');
  await page.getByLabel('Search filenames').fill('DOG');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 of 1 filename matches' })).toBeVisible();
  await expect(page.locator('.photo-card')).toHaveCount(1);
  await expect(page.locator('.photo-card').first()).toHaveAttribute('aria-label', 'Preview dog.jpg');
  await page.getByLabel('Search filenames').fill('missing-filename');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No matching filenames' })).toBeVisible();
  await page.getByLabel('Search by').selectOption('semantic');
  await expect(page.getByRole('heading', { name: 'No matching filenames' })).toHaveCount(0);
  await page.screenshot({ path: path.join(root, 'artifacts/e2e-search-controls.png'), fullPage: true });
  const unchanged = await runIndex(page, libraryId);
  assert.equal(unchanged.skipped_files, 2);
  assert.equal(unchanged.indexed_files, 0);
  await copyFile(path.join(fixtures, 'dog.jpg'), path.join(photos, 'another-dog.jpg'));
  const added = await runIndex(page, libraryId);
  assert.equal(added.new_files, 1); assert.equal(added.skipped_files, 2);
  const oldUrl = connection.baseUrl;
  await app.close(); app = null;
  await expect.poll(async () => { try { await fetch(`${oldUrl}/api/health`, { signal: AbortSignal.timeout(300) }); return false; } catch { return true; } }).toBe(true);
  page = await launch();
  await page.getByRole('heading', { name: 'Demo shoot' }).click();
  await expect(page.getByText('3 indexed photos', { exact: true })).toBeVisible();
  assert.equal((await runIndex(page, libraryId)).skipped_files, 3);
  await page.getByLabel('Describe a photo').fill('two cats resting on a sofa');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'closest photos' })).toBeVisible({ timeout: 60000 });
  await expect(page.locator('.photo-card').first()).toHaveAttribute('aria-label', 'Preview cats.jpg');
  console.log('PASS: offline real-model Electron flow, secure IPC, token enforcement, gallery, preview, semantic/filename ranking, empty states, incremental indexing, restart persistence, backend shutdown.');
  assert.ok((await stat(path.join(temp, 'state/shotcheck.sqlite3'))).size > 0);
} finally {
  if (app) await app.close();
  await rm(temp, { recursive: true, force: true });
}
