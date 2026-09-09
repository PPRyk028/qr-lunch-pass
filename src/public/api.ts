let csrf = '';

export async function api(path: string, body: unknown = {}, method = 'POST') {
  const response = await fetch(path, { method, headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify(body) });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error ?? 'Request failed');
  }
  return response.json();
}

export async function login(form: HTMLFormElement): Promise<string> {
  const data = await api('/api/login', Object.fromEntries(new FormData(form)));
  csrf = data.csrf;
  return data.role;
}

export async function logout(cleanup?: () => void) {
  await api('/api/logout');
  cleanup?.();
  window.location.reload();
}
