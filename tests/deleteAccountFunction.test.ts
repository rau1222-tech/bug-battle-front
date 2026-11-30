import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (req: Request) => Promise<Response>;

const getUser = vi.fn();
const deleteUser = vi.fn();
const createClient = vi.fn();

vi.mock('@supabase/supabase-js', () => ({ createClient: (...args: unknown[]) => createClient(...args) }));

let handler: Handler;
const originalDeno = (globalThis as { Deno?: unknown }).Deno;
const env: Record<string, string> = { SUPABASE_URL: 'https://project.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-key' };

beforeAll(async () => {
  (globalThis as { Deno?: unknown }).Deno = {
    serve: vi.fn((h: Handler) => {
      handler = h;
    }),
    env: { get: (k: string) => env[k] },
  };
  const modulePath = '../supabase/functions/delete-account/index.ts';
  await import(/* @vite-ignore */ modulePath);
});

afterAll(() => {
  (globalThis as { Deno?: unknown }).Deno = originalDeno;
});

beforeEach(() => {
  getUser.mockReset().mockResolvedValue({ data: { user: { id: 'user-1' } } });
  deleteUser.mockReset().mockResolvedValue({ error: null });
  createClient.mockReset().mockImplementation(() => ({ auth: { getUser, admin: { deleteUser } } }));
});

const request = (method: string, headers: Record<string, string> = {}) =>
  handler(new Request('https://fn.local/delete-account', { method, headers }));

describe('delete-account edge function', () => {
  it('answers CORS preflight requests without touching Supabase', async () => {
    const res = await request('OPTIONS');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('authorization');
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each(['GET', 'PUT', 'DELETE'])('rejects %s with 405', async (method) => {
    const res = await request(method);
    expect(res.status).toBe(405);
    expect(await res.json()).toEqual({ error: 'Method not allowed' });
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('returns 401 when the token does not belong to a user', async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const res = await request('POST', { Authorization: 'Bearer bad-token' });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthenticated' });
    expect(getUser).toHaveBeenCalledWith('bad-token');
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('returns 401 without an Authorization header', async () => {
    getUser.mockResolvedValue({ data: null });
    const res = await request('POST');
    expect(res.status).toBe(401);
    expect(getUser).toHaveBeenCalledWith('');
  });

  it('deletes the authenticated caller with a service-role client', async () => {
    const res = await request('POST', { Authorization: 'bearer good-token' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(createClient).toHaveBeenCalledWith('https://project.supabase.co', 'service-key', {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    expect(getUser).toHaveBeenCalledWith('good-token');
    expect(deleteUser).toHaveBeenCalledWith('user-1');
  });

  it('returns 500 when the deletion fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('cannot delete');
    deleteUser.mockResolvedValue({ error: failure });
    const res = await request('POST', { Authorization: 'Bearer t' });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal error' });
    expect(error).toHaveBeenCalledWith('delete-account failed:', failure);
    error.mockRestore();
  });

  it('returns 500 when auth lookup throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    getUser.mockRejectedValue(new Error('network'));
    const res = await request('POST', { Authorization: 'Bearer t' });
    expect(res.status).toBe(500);
    expect(deleteUser).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
