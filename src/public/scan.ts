import type { BrowserQRCodeReader, IScannerControls } from '@zxing/browser';
import { api, login, logout } from './api.js';

declare const ZXingBrowser: { BrowserQRCodeReader: typeof BrowserQRCodeReader };

const loginForm = document.querySelector<HTMLFormElement>('#login')!;
const loginNote = document.querySelector<HTMLElement>('#login-note')!;
const loginError = document.querySelector<HTMLElement>('#login-error')!;
const scanner = document.querySelector<HTMLElement>('#scanner')!;
const result = document.querySelector<HTMLElement>('#result')!;
const video = document.querySelector<HTMLVideoElement>('#camera')!;
const restartButton = document.querySelector<HTMLButtonElement>('#restart')!;
let scanning = false;
let starting = false;
let lastValue = '';
let lastAt = 0;
let controls: IScannerControls | undefined;
let resultTimer: number | undefined;
// Incremented on every camera stop so scans and results from an earlier camera run are ignored.
let cameraRun = 0;

function show(className: string, text: string) {
  result.className = className;
  result.textContent = text;
}

function ready() {
  show('ready', 'READY TO SCAN');
  scanning = true;
}

async function verify(studentNumber: string, run: number) {
  scanning = false;
  try {
    const { status } = await api('/api/verify', { studentNumber });
    if (run !== cameraRun) return;
    show(status, status.replace('_', ' ').toUpperCase());
  } catch (error) {
    if (run !== cameraRun) return;
    show('unknown', (error as Error).message);
  }
  resultTimer = window.setTimeout(() => { if (run === cameraRun) ready(); }, 1500);
}

function stopCamera() {
  cameraRun++;
  scanning = false;
  window.clearTimeout(resultTimer);
  controls?.stop();
  controls = undefined;
  (video.srcObject as MediaStream | null)?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
}

// Only one startup runs at a time because starts share the video element.
async function startCamera() {
  if (starting) return;
  starting = true;
  restartButton.disabled = true;
  stopCamera();
  const run = cameraRun;
  try {
    const reader = new ZXingBrowser.BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 100, delayBetweenScanSuccess: 100 });
    const started = await reader.decodeFromConstraints({ audio: false, video: { facingMode: { ideal: 'environment' } } }, video, (code) => {
      const value = code?.getText();
      if (run !== cameraRun || !scanning || !value || !/^[0-9]{1,20}$/.test(value)) return;
      if (value === lastValue && Date.now() - lastAt <= 2000) return;
      lastValue = value;
      lastAt = Date.now();
      void verify(value, run);
    });
    if (run !== cameraRun) {
      started.stop();
      return;
    }
    controls = started;
    ready();
  } catch {
    const current = run === cameraRun;
    stopCamera();
    if (current) show('unknown', 'CAMERA UNAVAILABLE');
  } finally {
    starting = false;
    restartButton.disabled = false;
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
document.querySelector('#logout')!.addEventListener('click', () => {
  loginError.textContent = '';
  logout(stopCamera).catch(() => {
    loginError.textContent = 'Log out failed. Try again.';
  });
});
