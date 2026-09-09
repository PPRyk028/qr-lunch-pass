import test from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './browser.js';

const { document, requests, reloads, take, settle } = installBrowser();
await import('../src/public/admin.js');

const lookupForm = document.querySelector('#lookup');
const studentInput = lookupForm.querySelector('[name=studentNumber]');
const searchButton = lookupForm.querySelector('button');
const editForm = document.querySelector('#edit');
const eligibleInput = editForm.querySelector('[name=eligible]');
const expiryInput = editForm.querySelector('[name=expiryDate]');
const saveButton = editForm.querySelector('button');
const current = document.querySelector('#current');
const loginError = document.querySelector('#login-error');

function search(studentNumber: string) {
  studentInput.value = studentNumber;
  void lookupForm.dispatch('submit');
}

function answerLookup(studentNumber: string, status: string, record: unknown) {
  take('/api/admin/lookup', studentNumber).respond(200, { studentNumber, status, record });
  take('/api/admin/history', studentNumber).respond(200, { history: [] });
}

test('Save binds to the identified loaded student, blocks Search while saving, and blocks editing while looking up', async () => {
  search('101');
  answerLookup('101', 'eligible', { eligible: true, expiry_date: '2030-01-01' });
  await settle();
  assert.equal(current.textContent, 'Student 101 — current eligibility: eligible');
  assert.equal(editForm.hidden, false);
  assert.equal(saveButton.disabled, false);

  // Editing the search input without submitting keeps 101 identified beside the edit controls and saves 101.
  studentInput.value = '202';
  assert.match(current.textContent, /101/);
  eligibleInput.checked = false;
  void editForm.dispatch('submit');
  await settle();

  // While Save is pending, Search is disabled and even submitting #lookup for 101 cannot load stale pre-save values.
  assert.equal(studentInput.disabled, true);
  assert.equal(searchButton.disabled, true);
  search('101');
  await settle();
  assert.equal(requests.some((request) => request.path === '/api/admin/lookup'), false);

  const saved101 = take('/api/admin/eligibility');
  assert.deepEqual(saved101.body, { studentNumber: '101', eligible: false, expiryDate: '2030-01-01' });
  saved101.respond(200, { status: 'not_eligible' });
  await settle();
  assert.equal(studentInput.disabled, false);
  assert.equal(searchButton.disabled, false);
  answerLookup('101', 'not_eligible', { eligible: false, expiry_date: '2030-01-01' });
  await settle();
  assert.equal(eligibleInput.checked, false);

  // Once a search for 202 starts, editing is disabled and submitting #edit cannot write 101's values to 202.
  search('202');
  await settle();
  assert.equal(editForm.hidden, true);
  assert.equal(eligibleInput.disabled, true);
  assert.equal(expiryInput.disabled, true);
  assert.equal(saveButton.disabled, true);
  void editForm.dispatch('submit');
  await settle();
  assert.equal(requests.some((request) => request.path === '/api/admin/eligibility'), false);

  answerLookup('202', 'unknown', null);
  await settle();
  assert.equal(current.textContent, 'Student 202 — current eligibility: unknown');
  void editForm.dispatch('submit');
  await settle();
  const failed202 = take('/api/admin/eligibility');
  assert.deepEqual(failed202.body, { studentNumber: '202', eligible: false, expiryDate: null });
  failed202.respond(500, { error: 'Internal server error' });
  await settle();
  assert.equal(current.textContent, 'Student 202 — save failed.');
  assert.equal(saveButton.disabled, false);
});

test('a superseded lookup response is discarded', async () => {
  search('303');
  search('404');
  answerLookup('404', 'not_eligible', { eligible: false, expiry_date: null });
  await settle();
  answerLookup('303', 'eligible', { eligible: true, expiry_date: '2030-01-01' });
  await settle();
  assert.equal(current.textContent, 'Student 404 — current eligibility: not eligible');
  assert.equal(eligibleInput.checked, false);
  void editForm.dispatch('submit');
  await settle();
  const saved404 = take('/api/admin/eligibility');
  assert.equal(saved404.body.studentNumber, '404');
  saved404.respond(200, { status: 'not_eligible' });
  await settle();
  answerLookup('404', 'not_eligible', { eligible: false, expiry_date: null });
  await settle();
});

test('logout reloads only after the server confirms logout', async () => {
  requests.length = 0;
  const logout = document.querySelector('#logout');
  void logout.dispatch('click');
  take('/api/logout').fail();
  await settle();
  assert.equal(reloads.length, 0);
  assert.equal(loginError.textContent, 'Log out failed. Try again.');

  void logout.dispatch('click');
  take('/api/logout').respond(500, { error: 'Internal server error' });
  await settle();
  assert.equal(reloads.length, 0);

  void logout.dispatch('click');
  take('/api/logout').respond(200, { ok: true });
  await settle();
  assert.equal(reloads.length, 1);
});
