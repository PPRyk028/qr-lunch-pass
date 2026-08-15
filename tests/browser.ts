// Minimal browser stand-in for running the page scripts under Node: just the DOM, fetch and window APIs they use.
type Listener = (event: { preventDefault(): void }) => unknown;

export class FakeElement {
  hidden = false;
  disabled = false;
  checked = false;
  value = '';
  textContent = '';
  className = '';
  srcObject: unknown = null;
  readonly children = new Map<string, FakeElement>();
  readonly listeners = new Map<string, Listener>();

  querySelector(selector: string): FakeElement {
    if (!this.children.has(selector)) this.children.set(selector, new FakeElement());
    return this.children.get(selector)!;
  }
  addEventListener(type: string, listener: Listener) { this.listeners.set(type, listener); }
  dispatch(type: string) { return this.listeners.get(type)!({ preventDefault() {} }); }
  createElement() { return new FakeElement(); }
  createTHead() { return this; }
  createTBody() { return this; }
  insertRow() { return this; }
  insertCell() { return new FakeElement(); }
  appendChild<T>(child: T) { return child; }
  replaceChildren() {}
}

class FakeFormData {
  constructor(private form: FakeElement) {}
  get(name: string) { return this.form.querySelector(`[name=${name}]`).value; }
  *[Symbol.iterator]() {
    for (const [selector, field] of this.form.children) yield [selector.slice('[name='.length, -1), field.value];
  }
}

export type FakeRequest = { path: string; body: any; respond(status: number, data: unknown): void; fail(): void };

export function installBrowser() {
  const document = new FakeElement();
  const requests: FakeRequest[] = [];
  const reloads: number[] = [];
  Object.assign(globalThis, {
    document,
    window: { location: { reload: () => reloads.push(Date.now()) }, setTimeout, clearTimeout },
    FormData: FakeFormData,
    fetch: (path: string, init: { body: string }) => new Promise((resolve, reject) => requests.push({
      path,
      body: JSON.parse(init.body),
      respond: (status, data) => resolve({ ok: status < 400, status, json: async () => data }),
      fail: () => reject(new TypeError('Failed to fetch'))
    }))
  });
  // Removes and returns the oldest pending request for a path (and student, when given).
  function take(path: string, studentNumber?: string): FakeRequest {
    const index = requests.findIndex((request) => request.path === path && (studentNumber === undefined || request.body.studentNumber === studentNumber));
    if (index === -1) throw new Error(`No pending request for ${path} ${studentNumber ?? ''}`);
    return requests.splice(index, 1)[0];
  }
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  return { document, requests, reloads, take, settle };
}
