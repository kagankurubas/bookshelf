import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import App from './App';
import { useAuth } from './hooks/useAuth';
import { useOfflineBookQueue } from './hooks/useOfflineBookQueue';
import { supabase } from './lib/supabaseClient';
import i18n from './i18n/i18n';

// useAuth/useOfflineBookQueue are mocked directly so each test controls
// auth/loading/online state without going through real Supabase auth
// timing or IndexedDB (both already have their own test coverage -
// useOnlineStatus.test.js, useAddOrQueueBook.test.js,
// useOfflineBookQueue.test.js). supabaseClient is still mocked because
// useReadingStats/useBooks/useLibraries import it at module load time
// regardless of which branch actually runs.
vi.mock('./hooks/useAuth');
vi.mock('./hooks/useOfflineBookQueue');
vi.mock('./lib/supabaseClient', () => ({
  supabase: {
    auth: { getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn() },
    from: vi.fn(),
    rpc: vi.fn(),
  },
}));

// Mimics Supabase's chainable query builder (select().eq().order() etc),
// same pattern as useBooks.test.js - resolves to an empty, successful
// result regardless of which table is queried.
function emptyQueryResult() {
  const builder = {};
  const self = () => builder;
  builder.select = vi.fn(self);
  builder.eq = vi.fn(self);
  builder.order = vi.fn(self);
  builder.then = (resolve) => Promise.resolve({ data: [], error: null }).then(resolve);
  return builder;
}

// supabase.rpc(): awaited directly or via .single(), both resolving empty.
function emptyRpcResult() {
  return {
    single: () => Promise.resolve({ data: null, error: null }),
    then: (resolve) => Promise.resolve({ data: [], error: null }).then(resolve),
  };
}

function mockAuth({ user = null, loading = false, isDemo = false } = {}) {
  useAuth.mockReturnValue({
    user,
    isDemo,
    loading,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
  });
}

function mockOnlineStatus({ isOnline = true, queuedCount = 0, unsentCount = 0 } = {}) {
  const queue = {
    isOnline,
    queuedCount,
    addOrQueueBook: vi.fn(),
    countUnsentForSignOut: vi.fn(() => Promise.resolve(unsentCount)),
    discardQueue: vi.fn(() => Promise.resolve()),
  };
  useOfflineBookQueue.mockReturnValue(queue);
  return queue;
}

const LOADING_TEXT = 'Yükleniyor...';
const SIGN_IN_TAB_TEXT = 'Giriş Yap';
const OFFLINE_BANNER_TEXT = 'İnternet bağlantın yok. Bazı özellikler çalışmayabilir.';

describe('App', () => {
  beforeEach(() => {
    supabase.from.mockReturnValue(emptyQueryResult());
    supabase.rpc.mockImplementation(emptyRpcResult);
  });

  it('shows the loading screen while auth is loading, not the auth screen or the logged-in app', () => {
    mockAuth({ loading: true });
    mockOnlineStatus({ isOnline: true });

    render(<App />);

    expect(screen.getByText(LOADING_TEXT)).toBeInTheDocument();
    expect(screen.queryAllByText(SIGN_IN_TAB_TEXT)).toHaveLength(0);
    expect(screen.queryByText(OFFLINE_BANNER_TEXT)).not.toBeInTheDocument();
  });

  it('shows the auth screen once auth has loaded and there is no user', () => {
    mockAuth({ loading: false, user: null });
    mockOnlineStatus({ isOnline: true });

    render(<App />);

    // Both the mode tab and the submit button read "Giriş Yap" in the
    // default sign-in mode.
    expect(screen.getAllByText(SIGN_IN_TAB_TEXT).length).toBeGreaterThan(0);
    expect(screen.queryByText(LOADING_TEXT)).not.toBeInTheDocument();
    expect(screen.queryByText(OFFLINE_BANNER_TEXT)).not.toBeInTheDocument();
  });

  it('shows the logged-in app once auth has loaded and a user is present', async () => {
    mockAuth({ loading: false, user: { id: 'u1', email: 'test@example.com' } });
    mockOnlineStatus({ isOnline: true });

    render(<App />);

    await waitFor(() => expect(screen.getByText('test@example.com')).toBeInTheDocument());
    expect(screen.queryAllByText(SIGN_IN_TAB_TEXT)).toHaveLength(0);
    expect(screen.queryByText(OFFLINE_BANNER_TEXT)).not.toBeInTheDocument();
  });

  it('shows the offline banner while auth is loading', () => {
    mockAuth({ loading: true });
    mockOnlineStatus({ isOnline: false });

    render(<App />);

    expect(screen.getByText(OFFLINE_BANNER_TEXT)).toBeInTheDocument();
  });

  it('shows the offline banner on top of the auth screen', () => {
    mockAuth({ loading: false, user: null });
    mockOnlineStatus({ isOnline: false });

    render(<App />);

    expect(screen.getByText(OFFLINE_BANNER_TEXT)).toBeInTheDocument();
  });

  it('shows the offline banner on top of the logged-in app', async () => {
    mockAuth({ loading: false, user: { id: 'u1', email: 'test@example.com' } });
    mockOnlineStatus({ isOnline: false });

    render(<App />);

    await waitFor(() => expect(screen.getByText('test@example.com')).toBeInTheDocument());
    expect(screen.getByText(OFFLINE_BANNER_TEXT)).toBeInTheDocument();
  });

  it('adds the queued-book count to the offline banner text when books are queued', () => {
    mockAuth({ loading: false, user: null });
    mockOnlineStatus({ isOnline: false, queuedCount: 3 });

    const { container } = render(<App />);

    expect(container.querySelector('.offline-banner').textContent).toContain(
      '3 kitap bağlantı gelince eklenecek.'
    );
  });

  it('opens the lazy-loaded Dashboard, Settings and AI chat from the logged-in app', async () => {
    mockAuth({ loading: false, user: { id: 'u1', email: 'test@example.com' } });
    mockOnlineStatus({ isOnline: true });

    render(<App />);
    await screen.findByText('test@example.com');

    fireEvent.click(screen.getByRole('button', { name: 'İstatistikler' }));
    expect(await screen.findByRole('heading', { name: 'İstatistikler' })).toBeInTheDocument();
    // The heading comes from PageTitle; the year select only exists once the lazy page has loaded.
    expect(await screen.findByRole('combobox', { name: 'Yıl seç' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    expect(await screen.findByRole('heading', { name: 'Ayarlar' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Kitap Asistanı' }));
    expect(await screen.findByRole('textbox', { name: 'Bir kitap hakkında soru sor...' })).toBeInTheDocument();
  });
});

describe('App in demo mode', () => {
  beforeEach(() => {
    supabase.from.mockReturnValue(emptyQueryResult());
    supabase.rpc.mockImplementation(emptyRpcResult);
    mockOnlineStatus({ isOnline: true });
  });

  const DEMO_BANNER_TEXT = 'Demo modu — paylaşılan örnek bir hesaba göz atıyorsun. Değişiklikler kaydedilmez.';

  it('shows the demo banner for the demo account only', async () => {
    mockAuth({ user: { id: 'demo', email: 'demo@example.com', app_metadata: { is_demo: true } }, isDemo: true });
    const { unmount } = render(<App />);
    expect(await screen.findByText(DEMO_BANNER_TEXT)).toBeInTheDocument();
    unmount();

    mockAuth({ user: { id: 'u1', email: 'test@example.com' } });
    render(<App />);
    await waitFor(() => expect(screen.getByText('test@example.com')).toBeInTheDocument());
    expect(screen.queryByText(DEMO_BANNER_TEXT)).not.toBeInTheDocument();
  });
});

describe('App sign-out button and the offline queue', () => {
  const user = { id: 'u1', email: 'test@example.com' };

  beforeEach(() => {
    supabase.from.mockReturnValue(emptyQueryResult());
    supabase.rpc.mockImplementation(emptyRpcResult);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function renderSignedIn(unsentCount) {
    mockAuth({ loading: false, user });
    const queue = mockOnlineStatus({ isOnline: true, unsentCount });
    render(<App />);
    const { signOut } = useAuth.mock.results.at(-1).value;
    await waitFor(() => expect(screen.getByText('test@example.com')).toBeInTheDocument());
    return { queue, signOut };
  }

  it('signs out straight away when nothing is waiting to be sent', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    const { queue, signOut } = await renderSignedIn(0);

    fireEvent.click(screen.getByRole('button', { name: 'Çıkış Yap' }));

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(queue.discardQueue).not.toHaveBeenCalled();
  });

  it('asks before discarding unsent books and stays signed in when the user cancels', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { queue, signOut } = await renderSignedIn(2);

    fireEvent.click(screen.getByRole('button', { name: 'Çıkış Yap' }));

    await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
    expect(confirmSpy.mock.calls[0][0]).toContain('henüz gönderilmemiş 2 kitap');
    expect(queue.discardQueue).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('discards the queue, then signs out, once the user confirms', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { queue, signOut } = await renderSignedIn(1);
    const order = [];
    queue.discardQueue.mockImplementation(async () => { order.push('discard'); });
    signOut.mockImplementation(async () => { order.push('signOut'); });

    fireEvent.click(screen.getByRole('button', { name: 'Çıkış Yap' }));

    await waitFor(() => expect(order).toEqual(['discard', 'signOut']));
  });

  it('still signs out when clearing the queue fails, leaving the records with their owner', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { queue, signOut } = await renderSignedIn(2);
    const failure = new Error('idb unavailable');
    queue.discardQueue.mockRejectedValue(failure);

    fireEvent.click(screen.getByRole('button', { name: 'Çıkış Yap' }));

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(queue.discardQueue).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(failure);
  });
});

describe('App page title', () => {
  const user = { id: 'u1', email: 'test@example.com' };
  const views = [
    ['Kitaplar', 'Kitaplar'],
    ['Tablo', 'Tablo'],
    ['Kitaplık Rafı', 'Kitaplık Rafı'],
    ['İstatistikler', 'İstatistikler'],
  ];

  beforeEach(() => {
    supabase.from.mockReturnValue(emptyQueryResult());
    supabase.rpc.mockImplementation(emptyRpcResult);
    mockAuth({ loading: false, user });
    mockOnlineStatus({ isOnline: true });
  });

  async function renderSignedIn() {
    render(<App />);
    await waitFor(() => expect(screen.getByText('test@example.com')).toBeInTheDocument());
  }

  it.each(views)('shows exactly one page heading, "%s", on that view', async (tabName, heading) => {
    await renderSignedIn();

    fireEvent.click(screen.getByRole('button', { name: tabName }));
    // Each view renders its own <main>, the lazy Statistics page only once loaded.
    await screen.findByRole('main');

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1));
  });

  it('marks only the active tab as the current page', async () => {
    await renderSignedIn();
    const tabNames = views.map(([tabName]) => tabName);
    const current = () => tabNames.filter((name) => screen.getByRole('button', { name }).getAttribute('aria-current') === 'page');

    expect(current()).toEqual(['Kitaplar']);
    fireEvent.click(screen.getByRole('button', { name: 'Tablo' }));
    expect(current()).toEqual(['Tablo']);
    expect(screen.getByRole('button', { name: 'Keşfet (yakında)' })).not.toHaveAttribute('aria-current');
  });

  it('names the statistics view "Statistics" in English, heading and tab alike', async () => {
    await i18n.changeLanguage('en');
    try {
      await renderSignedIn();
      fireEvent.click(screen.getByRole('button', { name: 'Statistics' }));
      expect(await screen.findByRole('heading', { level: 1, name: 'Statistics' })).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('tr');
    }
  });

  it('puts the active view in the browser tab title', async () => {
    await renderSignedIn();
    expect(document.title).toBe('Kitaplar · BookShelf');

    fireEvent.click(screen.getByRole('button', { name: 'Tablo' }));
    await waitFor(() => expect(document.title).toBe('Tablo · BookShelf'));
  });
});
