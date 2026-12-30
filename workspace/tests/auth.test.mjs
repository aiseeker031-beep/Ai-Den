import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, isValidEmail } from '../src/auth.mjs';

test('hashes and verifies valid passwords', () => {
  const hash = hashPassword('Str0ngPass!2026');
  assert.equal(verifyPassword('Str0ngPass!2026', hash), true);
  assert.equal(verifyPassword('WrongPass!2026', hash), false);
});

test('rejects short passwords', () => {
  assert.throws(() => hashPassword('short'), /at least 8 characters/);
});

test('validates email addresses', () => {
  assert.equal(isValidEmail('engineer@agenthq.dev'), true);
  assert.equal(isValidEmail('not-an-email'), false);
});
