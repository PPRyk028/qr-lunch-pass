import { api, login, logout } from './api.js';

const loginForm = document.querySelector<HTMLFormElement>('#login')!;
const loginNote = document.querySelector<HTMLElement>('#login-note')!;
const loginError = document.querySelector<HTMLElement>('#login-error')!;
const scanner = document.querySelector<HTMLElement>('#scanner')!;
const result = document.querySelector<HTMLElement>('#result')!;
const verifyForm = document.querySelector<HTMLFormElement>('#verify')!;
const verifyButton = verifyForm.querySelector<HTMLButtonElement>('button')!;

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await login(loginForm);
  } catch {
    loginError.textContent = 'Sign-in failed.';
    return;
  }
  loginForm.hidden = true;
  loginError.textContent = '';
  loginNote.textContent = 'Enter a student number.';
  scanner.hidden = false;
});

verifyForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (verifyButton.disabled) return;
  const studentNumber = new FormData(verifyForm).get('studentNumber');
  verifyButton.disabled = true;
  try {
    const { status } = await api('/api/verify', { studentNumber });
    result.className = status;
    result.textContent = status.replace('_', ' ').toUpperCase();
  } catch (error) {
    result.className = 'unknown';
    result.textContent = (error as Error).message;
  } finally {
    verifyButton.disabled = false;
  }
});

document.querySelector('#logout')!.addEventListener('click', () => {
  loginError.textContent = '';
  logout().catch(() => {
    loginError.textContent = 'Log out failed. Try again.';
  });
});
