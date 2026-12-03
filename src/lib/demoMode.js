// The public demo account: read-only, enforced by the server (migration 016,
// ai-chat, delete-account). These client checks only turn a refused write
// into a clear message before anything changes on screen or gets queued.

// Only service_role can write app_metadata; user_metadata is never trusted.
export function isDemoUser(user) {
  return user?.app_metadata?.is_demo === true;
}

export class DemoReadOnlyError extends Error {
  constructor() {
    super('The demo account is read-only.');
    this.name = 'DemoReadOnlyError';
    this.code = 'demo_read_only';
  }
}

// The banner listens here, so a refused write is announced even where the
// caller swallows the error (shelf drag-and-drop, for one).
const listeners = new Set();

export function onDemoWriteBlocked(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// The message key for a failed write: the demo notice when the demo account
// was refused, otherwise the caller's own key.
export function writeErrorKey(err, fallbackKey) {
  return err instanceof DemoReadOnlyError ? 'demo.readOnly' : fallbackKey;
}

export function assertWritable(readOnly) {
  if (!readOnly) return;
  listeners.forEach((listener) => listener());
  throw new DemoReadOnlyError();
}

// Credentials of the shared demo account, public by design. The button is
// only shown when both are set.
export function getDemoCredentials() {
  const email = import.meta.env.VITE_DEMO_EMAIL;
  const password = import.meta.env.VITE_DEMO_PASSWORD;
  return email && password ? { email, password } : null;
}
