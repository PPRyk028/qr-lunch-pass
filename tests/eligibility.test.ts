import test from 'node:test';
import assert from 'node:assert/strict';
import { eligibilityStatus, schoolDate, validExpiry, validStudentNumber } from '../src/eligibility.js';

test('eligibility status semantics including expiry edges', () => {
  assert.equal(eligibilityStatus({ eligible: true, expiry_date: null }, '2026-08-31'), 'eligible');
  assert.equal(eligibilityStatus({ eligible: false, expiry_date: '2026-12-01' }, '2026-08-31'), 'not_eligible');
  assert.equal(eligibilityStatus({ eligible: true, expiry_date: '2026-08-30' }, '2026-08-31'), 'expired');
  assert.equal(eligibilityStatus({ eligible: true, expiry_date: '2026-08-31' }, '2026-08-31'), 'eligible');
  assert.equal(eligibilityStatus(undefined, '2026-08-31'), 'unknown');
});

test('expiry uses Pacific/Auckland local date rather than UTC', () => {
  assert.equal(schoolDate(new Date('2026-08-31T10:30:00Z')), '2026-08-31');
  assert.equal(schoolDate(new Date('2026-08-31T12:30:00Z')), '2026-09-01');
  assert.equal(eligibilityStatus({ eligible: true, expiry_date: '2026-08-31' }, schoolDate(new Date('2026-08-31T12:30:00Z'))), 'expired');
});

test('input validation rejects malformed student numbers and dates including year zero', () => {
  assert.equal(validStudentNumber('123456'), true);
  assert.equal(validStudentNumber('12A'), false);
  assert.equal(validStudentNumber(''), false);
  assert.equal(validExpiry(null), true);
  assert.equal(validExpiry('0001-01-01'), true);
  assert.equal(validExpiry('0000-01-01'), false);
  assert.equal(validExpiry('2026-02-29'), false);
  assert.equal(validExpiry('31/08/2026'), false);
});
