import type { BrowserQRCodeReader, IScannerControls } from '@zxing/browser';
import { api, login } from './api.js';

declare const ZXingBrowser: { BrowserQRCodeReader: typeof BrowserQRCodeReader };

const loginForm = document.querySelector<HTMLFormElement>('#login')!;
const loginNote = document.querySelector<HTMLElement>('#login-note')!;
const loginError = document.querySelector<HTMLElement>('#login-error')!;
const scanner = document.querySelector<HTMLElement>('#scanner')!;
const result = document.querySelector<HTMLElement>('#result')!;
const video = document.querySelector<HTMLVideoElement>('#camera')!;
const restartButton = document.querySelector<HTMLButtonElement>('#restart')!;
const logoutButton = document.querySelector<HTMLButtonElement>('#logout')!;
let controls: IScannerControls | undefined;
let resultTimer: number | undefined;
let scanning = false;
let closed = false;
let lastValue = '';
let lastAt = 0;

function show(className: string, text: string) {
  result.className = className;
  result.textContent = text;
}

function ready() {
  show('ready', 'READY TO SCAN');
  scanning = true;
}

function stopCamera() {
  scanning = false;
  window.clearTimeout(resultTimer);
  controls?.stop();
  controls = undefined;
  (video.srcObject as MediaStream | null)?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
}

async function verify(studentNumber: string) {
  scanning = false;
  restartButton.disabled = true;
  try {
    const { status } = await api('/api/verify', { studentNumber });
    if (!closed) show(status, status.replace('_', ' ').toUpperCase());
  } catch (error) {
    if (!closed) show('unknown', (error as Error).message);
  } finally {
    if (!closed) {
      restartButton.disabled = false;
      resultTimer = window.setTimeout(ready, 1500);
    }
  }
}

async function startCamera() {
  if (restartButton.disabled || closed) return;
  restartButton.disabled = true;
  stopCamera();
  try {
    const reader = new ZXingBrowser.BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 100, delayBetweenScanSuccess: 100 });
    controls = await reader.decodeFromConstraints({ audio: false, video: { facingMode: { ideal: 'environment' } } }, video, (code) => {
      const value = code?.getText();
      if (!scanning || !value || !/^[0-9]{1,20}$/.test(value)) return;
      const now = Date.now();
      if (value === lastValue && now - lastAt <= 2000) return;
      lastValue = value;
      lastAt = now;
      void verify(value);
    });
    if (closed) stopCamera();
    else ready();
  } catch {
    stopCamera();
    if (!closed) show('unknown', 'CAMERA UNAVAILABLE');
  } finally {
    restartButton.disabled = closed;
  }
}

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
  loginNote.textContent = 'Point the camera at a student QR code.';
  scanner.hidden = false;
  await startCamera();
});

restartButton.addEventListener('click', startCamera);
logoutButton.addEventListener('click', async () => {
  if (logoutButton.disabled) return;
  logoutButton.disabled = true;
  loginError.textContent = '';
  try {
    await api('/api/logout');
    closed = true;
    stopCamera();
    window.location.reload();
  } catch {
    logoutButton.disabled = false;
    loginError.textContent = 'Log out failed. Try again.';
  }
});
