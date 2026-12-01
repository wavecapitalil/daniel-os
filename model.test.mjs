import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchRecords, validateDashboard } from './model.mjs';

const empty = JSON.parse(readFileSync(new URL('./data/dashboard.json', import.meta.url)));
test('tracks all four empty collections in the actual data file', () => {
  assert.equal(validateDashboard(empty), empty);
  assert.equal(Object.keys(empty).length, 5);
});
test('rejects invalid schema, missing collections and duplicate ids across collections', () => {
  assert.throws(() => validateDashboard({ ...empty, schemaVersion: 2 }));
  assert.throws(() => validateDashboard({ ...empty, tasks: null }));
  const item = { id: 'dupe', title: 'דוגמה' };
  assert.throws(() => validateDashboard({ ...empty, projects: [item], tasks: [item] }));
});
test('matches all search terms across Hebrew and Latin fields', () => {
  const items = [{ id: 'example', title: 'בדיקת KPI', status: 'ממתין', detail: 'דוגמה בדויה' }];
  assert.deepEqual(matchRecords(items, '  kpi ממתין '), items);
  assert.deepEqual(matchRecords(items, ''), items);
  assert.deepEqual(matchRecords(items, 'KPI הושלם'), []);
});
