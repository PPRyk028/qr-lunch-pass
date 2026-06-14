import { api, login, logout } from './api.js';

const loginForm = document.querySelector<HTMLFormElement>('#login')!;
const loginError = document.querySelector<HTMLElement>('#login-error')!;
const manager = document.querySelector<HTMLElement>('#manager')!;
const lookupForm = document.querySelector<HTMLFormElement>('#lookup')!;
const lookupInput = lookupForm.querySelector<HTMLInputElement>('[name=studentNumber]')!;
const searchButton = lookupForm.querySelector<HTMLButtonElement>('button')!;
const current = document.querySelector<HTMLElement>('#current')!;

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
  searchButton.disabled = true;
  current.textContent = '';
  try {
    const lookup = await api('/api/admin/lookup', { studentNumber: number });
    current.textContent = `Student ${number} — current eligibility: ${lookup.status.replace('_', ' ')}`;
  } catch {
    current.textContent = 'Lookup failed.';
  } finally {
    searchButton.disabled = false;
  }
});

document.querySelector('#logout')!.addEventListener('click', () => {
  loginError.textContent = '';
  logout().catch(() => {
    loginError.textContent = 'Log out failed. Try again.';
  });
});
