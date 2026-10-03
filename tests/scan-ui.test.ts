import test from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './browser.js';

const { document, reloads, take, settle } = installBrowser();
type Start = {
  stream: { id: number; getTracks: () => Array<{ stop(): void }> };
  scan: (code: { getText(): string }) => void;
  finish: () => void;
  stopped: () => boolean;
};
const starts: Start[] = [];
let nextStreamId = 1;

const zxing = {
  BrowserQRCodeReader: class {
    decodeFromConstraints(_constraints: unknown, preview: { srcObject: unknown }, callback: (code: { getText(): string }) => void) {
      let stopped = false;
      const stream = { id: nextStreamId++, getTracks: () => [{ stop: () => { stopped = true; } }] };
      return new Promise((resolve) => starts.push({
        stream,
        scan: callback,
        stopped: () => stopped,
        finish: () => {
          preview.srcObject = stream;
          resolve({
            stop: () => {
              stopped = true;
              preview.srcObject = null;
            }
          });
        }
      }));
    }
  }
};
await import('../src/public/scan.js');

test('missing ZXing script surfaces CAMERA UNAVAILABLE and releases Restart; single-startup and stale-verify guards hold', async () => {
  const video = document.querySelector('#camera');
  const restart = document.querySelector('#restart');
  const result = document.querySelector('#result');
  const logout = document.querySelector('#logout');
  const loginError = document.querySelector('#login-error');

  // Sign in before ZXingBrowser has loaded: must report CAMERA UNAVAILABLE and leave Restart enabled.
  void document.querySelector('#login').dispatch('submit');
  take('/api/login').respond(200, { role: 'scanner', csrf: 'token' });
  await settle();
  assert.equal(result.textContent, 'CAMERA UNAVAILABLE');
  assert.equal(restart.disabled, false);

  // Once ZXingBrowser becomes available, clicking Restart recovers cleanly.
  Object.assign(globalThis, { ZXingBrowser: zxing });
  void restart.dispatch('click');
  await settle();
  assert.equal(starts.length, 1);
  assert.equal(restart.disabled, true);

  // Even a direct click while startup #1 is pending must not start a second reader on the shared video element.
  void restart.dispatch('click');
  await settle();
  assert.equal(starts.length, 1);

  starts[0].finish();
  await settle();
  assert.equal(restart.disabled, false);
  assert.equal(video.srcObject, starts[0].stream);
  assert.equal(result.textContent, 'READY TO SCAN');

  // Scan a QR code during run #1, then restart before /api/verify finishes.
  starts[0].scan({ getText: () => '12345' });
  const pendingVerify = take('/api/verify', '12345');

  void restart.dispatch('click');
  await settle();
  assert.equal(starts[0].stopped(), true);
  assert.equal(starts.length, 2);
  starts[1].finish();
  await settle();
  assert.equal(video.srcObject, starts[1].stream);
  assert.equal(result.textContent, 'READY TO SCAN');

  // The late verify response from run #1 must not overwrite READY TO SCAN or clear the active preview.
  pendingVerify.respond(200, { status: 'eligible' });
  await settle();
  assert.equal(result.textContent, 'READY TO SCAN');
  assert.equal(video.srcObject, starts[1].stream);

  // A failed logout keeps the active preview running and displays an error; a confirmed logout stops it and reloads.
  void logout.dispatch('click');
  take('/api/logout').fail();
  await settle();
  assert.equal(reloads.length, 0);
  assert.equal(starts[1].stopped(), false);
  assert.equal(video.srcObject, starts[1].stream);
  assert.equal(loginError.textContent, 'Log out failed. Try again.');

  void logout.dispatch('click');
  take('/api/logout').respond(200, { ok: true });
  await settle();
  assert.equal(starts[1].stopped(), true);
  assert.equal(video.srcObject, null);
  assert.equal(reloads.length, 1);
});
