// The demo account on a browser a regular user left unsent books on: the
// real auth hook and the real IndexedDB queue (fake-indexeddb) together.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useAuth } from './useAuth';
import { useOfflineBookQueue } from './useOfflineBookQueue';
import { enqueueBook, getQueuedBooks } from '../lib/offlineBookQueue';
import { DemoReadOnlyError } from '../lib/demoMode';
import { supabase } from '../lib/supabaseClient';

vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      signOut: vi.fn(),
    },
  },
}));

const LIBRARIES = {
  'user-a': [{ id: 'lib-a', isDefault: true }],
  'user-b': [{ id: 'lib-b', isDefault: true }],
  demo: [{ id: 'lib-demo', isDefault: true }],
};
const sessionFor = (id) => ({
  user: { id, email: `${id}@test.com`, app_metadata: id === 'demo' ? { is_demo: true } : {} },
});

function useSharedBrowser({ addBookForSync, refreshStats }) {
  const { user, isDemo } = useAuth();
  const queue = useOfflineBookQueue({
    userId: user?.id,
    libraries: LIBRARIES[user?.id] ?? [],
    addBook: vi.fn(),
    addBookForSync,
    refreshStats,
    isReady: Boolean(user),
    readOnly: isDemo,
  });
  return { user, queue };
}

async function renderSignedOutBrowser() {
  let trigger;
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  supabase.auth.onAuthStateChange.mockImplementation((cb) => {
    trigger = cb;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  const addBookForSync = vi.fn().mockResolvedValue({ id: 'saved' });
  const refreshStats = vi.fn();
  const hook = renderHook(() => useSharedBrowser({ addBookForSync, refreshStats }));
  await waitFor(() => expect(trigger).toBeTypeOf('function'));
  const signIn = async (id) => {
    await act(async () => trigger('SIGNED_IN', sessionFor(id)));
  };
  const signOut = async () => {
    await act(async () => trigger('SIGNED_OUT', null));
  };
  return { ...hook, addBookForSync, refreshStats, signIn, signOut };
}

const titles = (records) => records.map((record) => record.title).sort();

beforeEach(async () => {
  vi.clearAllMocks();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('bookshelf-offline-queue');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
  Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true });
  vi.stubGlobal('caches', { delete: vi.fn().mockResolvedValue(true) });
});

// User A's session expired with two unsent books, then a visitor tried the
// demo on the same browser and signed out again.
async function demoVisitAfterExpiredSession() {
  await enqueueBook('user-a', { title: 'A one', libraryIds: ['lib-a'] });
  await enqueueBook('user-a', { title: 'A two', libraryIds: ['lib-a'] });
  const browser = await renderSignedOutBrowser();

  await browser.signIn('demo');
  await waitFor(() => expect(browser.result.current.user?.id).toBe('demo'));
  await act(async () => {
    window.dispatchEvent(new Event('online'));
  });

  expect(browser.addBookForSync).not.toHaveBeenCalled();
  expect(browser.result.current.queue.queuedCount).toBe(0);
  expect(browser.result.current.queue.failedCount).toBe(0);
  await expect(browser.result.current.queue.countUnsentForSignOut()).resolves.toBe(0);
  await expect(browser.result.current.queue.addOrQueueBook({ title: 'Demo add' })).rejects.toBeInstanceOf(DemoReadOnlyError);
  expect(titles(await getQueuedBooks('user-a'))).toEqual(['A one', 'A two']);
  expect(await getQueuedBooks('demo')).toEqual([]);

  await browser.signOut();
  return browser;
}

describe('offline queue around a demo visit on a shared browser', () => {
  it('keeps the original owner\'s books for them when they sign back in first', async () => {
    const browser = await demoVisitAfterExpiredSession();

    await browser.signIn('user-a');
    await waitFor(() => expect(browser.addBookForSync).toHaveBeenCalledTimes(2));
    expect(browser.addBookForSync.mock.calls.map(([fields]) => fields.title).sort()).toEqual(['A one', 'A two']);
    await waitFor(async () => expect(await getQueuedBooks('user-a')).toEqual([]));
  });

  it('still drops them when a different regular user signs in next', async () => {
    const browser = await demoVisitAfterExpiredSession();

    await browser.signIn('user-b');
    await waitFor(async () => expect(await getQueuedBooks('user-a')).toEqual([]));
    expect(browser.addBookForSync).not.toHaveBeenCalled();
  });
});
