import test from 'node:test';
import assert from 'node:assert/strict';
import { auditProvenance, formatReport, walk } from '../src/index.js';

test('walks example repository', () => {
  const files = walk('examples/good');
  assert.ok(files.some(f => f.endsWith('release.yml')));
});

test('passes strict good repository', () => {
  const report = auditProvenance('examples/good', { profile: 'strict', failOnWarning: true });
  assert.equal(report.ok, true);
  assert.equal(report.grade, 'A');
  assert.ok(report.evidenceFiles.length >= 2);
});

test('fails bad repository', () => {
  const report = auditProvenance('examples/bad', { profile: 'basic' });
  assert.equal(report.ok, false);
  assert.match(report.errors.join('\n'), /Provenance cannot be none/);
  assert.match(report.errors.join('\n'), /secret-like/);
});

test('fails missing directory', () => {
  const report = auditProvenance('examples/does-not-exist');
  assert.equal(report.ok, false);
  assert.match(report.errors.join('\n'), /does not exist/);
});

test('formats reports', () => {
  const report = auditProvenance('examples/good');
  assert.doesNotThrow(() => JSON.parse(formatReport(report, 'json')));
  assert.match(formatReport(report, 'markdown'), /Provenance Doctor Report/);
});
