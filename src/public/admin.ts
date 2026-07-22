import { api, login, logout } from './api.js';

type Change = { changed_at: string; old_eligible: boolean | null; new_eligible: boolean; old_expiry: string | null; new_expiry: string | null; changed_by: string };

const loginForm = document.querySelector<HTMLFormElement>('#login')!;
const loginError = document.querySelector<HTMLElement>('#login-error')!;
const manager = document.querySelector<HTMLElement>('#manager')!;
const lookupForm = document.querySelector<HTMLFormElement>('#lookup')!;
const lookupInput = lookupForm.querySelector<HTMLInputElement>('[name=studentNumber]')!;
const searchButton = lookupForm.querySelector<HTMLButtonElement>('button')!;
const current = document.querySelector<HTMLElement>('#current')!;
const editForm = document.querySelector<HTMLFormElement>('#edit')!;
const eligibleInput = editForm.querySelector<HTMLInputElement>('[name=eligible]')!;
const expiryInput = editForm.querySelector<HTMLInputElement>('[name=expiryDate]')!;
const saveButton = editForm.querySelector<HTMLButtonElement>('button')!;
const history = document.querySelector<HTMLElement>('#history')!;
let shownStudent = '';

function setBusy(busy: boolean) {
  lookupInput.disabled = busy;
  searchButton.disabled = busy;
  eligibleInput.disabled = busy;
  expiryInput.disabled = busy;
  saveButton.disabled = busy;
}

function renderHistory(changes: Change[]) {
  if (!changes.length) {
    history.textContent = 'No changes recorded.';
    return;
  }
  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  for (const label of ['When', 'Change', 'By']) head.appendChild(document.createElement('th')).textContent = label;
  const rows = table.createTBody();
  for (const change of changes) {
    const row = rows.insertRow();
    row.insertCell().textContent = new Date(change.changed_at).toLocaleString();
    row.insertCell().textContent = `${change.old_eligible ?? 'new'} → ${change.new_eligible}; ${change.old_expiry ?? 'none'} → ${change.new_expiry ?? 'none'}`;
    row.insertCell().textContent = change.changed_by;
  }
  history.replaceChildren(table);
}

async function showStudent(number: string) {
  shownStudent = '';
  editForm.hidden = true;
  current.textContent = '';
  history.textContent = '';
  try {
    const [lookup, audit] = await Promise.all([api('/api/admin/lookup', { studentNumber: number }), api('/api/admin/history', { studentNumber: number })]);
    shownStudent = number;
    current.textContent = `Student ${number} — current eligibility: ${lookup.status.replace('_', ' ')}`;
    eligibleInput.checked = lookup.record?.eligible ?? false;
    expiryInput.value = lookup.record?.expiry_date ?? '';
    editForm.hidden = false;
    renderHistory(audit.history);
  } catch {
    current.textContent = 'Lookup failed.';
  }
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    if (await login(loginForm) !== 'admin') {
      await api('/api/logout');
      throw new Error('Not an admin');
    }
  } catch {
    loginError.textContent = 'Admin sign-in failed.';
    return;
  }
  loginForm.hidden = true;
  loginError.textContent = '';
  manager.hidden = false;
});

lookupForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (searchButton.disabled) return;
  const number = lookupInput.value;
  setBusy(true);
  try {
    await showStudent(number);
  } finally {
    setBusy(false);
  }
});

editForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saveButton.disabled || !shownStudent) return;
  const studentNumber = shownStudent;
  const eligible = eligibleInput.checked;
  const expiryDate = expiryInput.value || null;
  setBusy(true);
  try {
    await api('/api/admin/eligibility', { studentNumber, eligible, expiryDate }, 'PUT');
    await showStudent(studentNumber);
  } catch {
    current.textContent = `Student ${studentNumber} — save failed.`;
  } finally {
    setBusy(false);
  }
});

document.querySelector('#logout')!.addEventListener('click', () => {
  loginError.textContent = '';
  logout().catch(() => {
    loginError.textContent = 'Log out failed. Try again.';
  });
});
