import { test, expect } from './setup';

test('imports project copies with the same name and backs up all their memory without an AI key', async ({ unlockedPage: page }) => {
  const openImport = async () => {
    const field = page.getByRole('textbox', { name: 'Or paste a project backup' });
    const accordion = page.getByRole('button', { name: /Project backup/ });
    if (await accordion.getAttribute('aria-expanded') !== 'true') await accordion.click();
    return field;
  };

  for (const [index, value] of ['First project memory', 'Second project memory'].entries()) {
    const field = await openImport();
    await field.fill(JSON.stringify({
      project: { id: 1, name: 'Same project name', memory: 'Project instructions' },
      memoryEntries: [{ id: 1, project_id: 1, category: 'custom', key: 'Memory', value }],
    }));
    await page.getByRole('button', { name: 'Restore as a new project', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Select project Same project name', exact: true })).toHaveCount(index + 1);
  }

  await page.getByRole('button', { name: /Browser snapshot/ }).click();
  const save = page.getByRole('button', { name: 'Save local snapshot' });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByText('Local snapshot saved')).toBeVisible();
  expect(await page.evaluate(() => {
    const snapshot = JSON.parse(localStorage.getItem('drafter-sync-backup-data') ?? 'null');
    return {
      names: snapshot.projects.map((p: { name: string }) => p.name),
      projectIds: new Set(snapshot.memoryEntries.map((e: { project_id: number }) => e.project_id)).size,
      values: snapshot.memoryEntries.map((e: { value: string }) => e.value).sort(),
    };
  })).toEqual({
    names: ['Same project name', 'Same project name'],
    projectIds: 2,
    values: ['First project memory', 'Second project memory'],
  });
  expect(await page.getByRole('button', { name: 'Send invitation' }).count()).toBe(0);
});

test('portable backup restores visible history and memory in a clean browser profile', async ({ unlockedPage: page, browser }) => {
  const backupPanel = (p: typeof page) => p.getByRole('button', { name: /Project backup/ });
  await backupPanel(page).click();
  await page.getByRole('textbox', { name: 'Or paste a project backup' }).fill(JSON.stringify({
    format: 'drafter-project',
    version: 1,
    project: { name: 'Verified portable project', memory: 'Project note Α' },
    memoryEntries: [{ category: 'custom', key: 'Constraint', value: 'Restore memory marker', confidence: 0.6, task_ref: 12 }],
    tasks: [
      { ref: 12, task_type: 'test_cases', context: 'Original requirement', output: 'Restored result marker', created_at: '2025-12-10 10:34:20' },
      { ref: 17, task_type: 'bug_report', context: 'Second requirement', output: 'Another saved result', created_at: '2025-12-09 10:34:20' },
    ],
  }));
  await expect(page.getByText('History: 2 · Memory: 1')).toBeVisible();
  await page.getByRole('button', { name: 'Restore as a new project' }).click();
  await expect(page.getByRole('button', { name: 'Select project Verified portable project' })).toBeVisible();
  if (await backupPanel(page).getAttribute('aria-expanded') !== 'true') await backupPanel(page).click();
  await page.getByRole('button', { name: 'Prepare backup' }).click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download JSON' }).click(),
  ]);
  const data = await file.createReadStream();
  expect(data).not.toBeNull();
  const chunks: Buffer[] = [];
  for await (const chunk of data!) chunks.push(Buffer.from(chunk));
  const json = Buffer.concat(chunks);
  const parsed = JSON.parse(json.toString('utf8'));
  expect(parsed.format).toBe('drafter-project');
  expect(parsed.tasks.map((row: { output: string }) => row.output)).toEqual(['Restored result marker', 'Another saved result']);
  expect(parsed.memoryEntries[0].task_ref).toBe(parsed.tasks[0].ref);
  expect(Object.keys(parsed.project).sort()).toEqual(['description', 'memory', 'name']);

  const clean = await browser.newContext({ locale: 'en-US' });
  try {
    await clean.addInitScript(() => localStorage.setItem('drafter-onboarding-seen', 'true'));
    const restored = await clean.newPage();
    await restored.goto(page.url());
    await backupPanel(restored).click();
    await restored.getByLabel('Open JSON file').setInputFiles({ name: 'restored-project.json', mimeType: 'application/json', buffer: json });
    await expect(restored.getByText('History: 2 · Memory: 1')).toBeVisible();
    await restored.getByRole('button', { name: 'Restore as a new project' }).click();
    await restored.getByRole('button', { name: 'Select project Verified portable project' }).click();
    await expect(restored.getByRole('textbox', { name: 'Project memory notes' })).toHaveValue('Project note Α');
    await restored.getByRole('button', { name: /Structured Memory/ }).click();
    await expect(restored.getByText('Restore memory marker')).toBeVisible();
    await restored.getByRole('tab', { name: /History/ }).click();
    await expect(restored.getByRole('button', { name: /clear all/i })).toBeVisible();
    await restored.getByRole('searchbox', { name: /search/i }).fill('Restored result marker');
    await expect(restored.getByText('Original requirement', { exact: true }).filter({ visible: true })).toBeVisible();
    await restored.getByRole('button', { name: /Original requirement/ }).click();
    await restored.getByRole('button', { name: 'Load Session', exact: true }).click();
    await restored.getByRole('button', { name: 'Export options' }).click();
    const [report] = await Promise.all([
      restored.waitForEvent('download'),
      restored.getByRole('button', { name: /JSON Raw data/ }).click(),
    ]);
    const reportData = await report.createReadStream();
    expect(reportData).not.toBeNull();
    const reportChunks: Buffer[] = [];
    for await (const chunk of reportData!) reportChunks.push(Buffer.from(chunk));
    const exported = JSON.parse(Buffer.concat(reportChunks).toString('utf8'));
    expect(exported.project).toBe('Verified portable project');
    expect(exported.output).toBe('Restored result marker');
  } finally { await clean.close(); }
});

test('keyboard edits preserve a multiline note in the downloaded backup', async ({ unlockedPage: page }) => {
  const panel = page.getByRole('button', { name: /Project backup/ });
  await panel.click();
  const original = '  First step\n\n  Second step';
  await page.getByRole('textbox', { name: 'Or paste a project backup' }).fill(JSON.stringify({
    project: { name: 'Multiline notebook' },
    memoryEntries: [{ category: 'custom', key: 'steps', value: original }],
  }));
  await page.getByRole('button', { name: 'Restore as a new project' }).click();
  await page.getByRole('button', { name: 'Select project Multiline notebook' }).click();
  await page.getByRole('button', { name: /Structured Memory/ }).click();
  await page.getByRole('button', { name: /First step/ }).press('Enter');
  const editor = page.getByRole('textbox', { name: 'Edit value for steps' });
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue(original);
  await editor.press('Control+End');
  await editor.press('Shift+Enter');
  await editor.pressSequentially('Third step');
  await editor.press('Enter');
  await expect(editor).toHaveCount(0);
  if (await panel.getAttribute('aria-expanded') !== 'true') await panel.click();
  await page.getByRole('button', { name: 'Prepare backup' }).click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download JSON' }).click(),
  ]);
  const stream = await file.createReadStream();
  expect(stream).not.toBeNull();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const snapshot = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  expect(snapshot.memoryEntries[0].value).toBe(original + '\nThird step');
});
