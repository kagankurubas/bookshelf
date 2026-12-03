import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createAnonClient, createServiceRoleClient } from '../rls/fixtures.js';
import { seedDemo, DemoSeedError } from '../../../scripts/demo/seedDemo.js';
import { DEMO_BOOK_COUNT } from '../../../scripts/demo/demoData.js';

// The seed script against the real local stack, with migration 016's
// auth.users trigger in place: re-runs must never try to update the user.
const PASSWORD = 'Seed-Test-Password-123!';
const NEW_PASSWORD = 'Seed-Test-Rotated-456!';
const uniqueEmail = (label) => `seed-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;

async function canSignIn(email, password) {
  const { error } = await createAnonClient().auth.signInWithPassword({ email, password });
  return error === null;
}

async function countsFor(admin, userId) {
  const count = async (table) => (await admin.from(table).select('*', { count: 'exact', head: true }).eq('user_id', userId)).count;
  return { books: await count('books'), libraries: await count('libraries'), conversations: await count('ai_conversations') };
}

describe('demo seed script', () => {
  let admin;
  const createdIds = new Set();

  beforeAll(() => {
    admin = createServiceRoleClient();
  });

  afterAll(async () => {
    await Promise.all([...createdIds].map((id) => admin.auth.admin.deleteUser(id)));
  });

  it('creates the user once and leaves the same data on every run', async () => {
    const email = uniqueEmail('repeat');
    const first = await seedDemo(admin, { email, password: PASSWORD });
    createdIds.add(first.userId);
    expect(first.created).toBe(true);
    expect(await countsFor(admin, first.userId)).toEqual({ books: DEMO_BOOK_COUNT, libraries: 1, conversations: 1 });

    const second = await seedDemo(admin, { email, password: PASSWORD });
    expect(second).toMatchObject({ userId: first.userId, created: false });
    expect(await countsFor(admin, first.userId)).toEqual({ books: DEMO_BOOK_COUNT, libraries: 1, conversations: 1 });
    expect(await canSignIn(email, PASSWORD)).toBe(true);

    const { data } = await admin.auth.admin.getUserById(first.userId);
    expect(data.user.app_metadata.is_demo).toBe(true);
  });

  it('does not need the password on a re-run', async () => {
    const email = uniqueEmail('no-password');
    const { userId } = await seedDemo(admin, { email, password: PASSWORD });
    createdIds.add(userId);
    await expect(seedDemo(admin, { email })).resolves.toMatchObject({ userId, created: false });
  });

  it('refuses an existing account that is not flagged as demo, and writes nothing', async () => {
    const email = uniqueEmail('real');
    const { data } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
    createdIds.add(data.user.id);

    await expect(seedDemo(admin, { email, password: PASSWORD })).rejects.toBeInstanceOf(DemoSeedError);
    expect(await countsFor(admin, data.user.id)).toEqual({ books: 0, libraries: 0, conversations: 0 });
    const { data: after } = await admin.auth.admin.getUserById(data.user.id);
    expect(after.user.app_metadata.is_demo).toBeUndefined();
  });

  it('finishes a run that died between creating the user and flagging it', async () => {
    const email = uniqueEmail('pending');
    const { data } = await admin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      app_metadata: { demo_pending: true },
    });
    createdIds.add(data.user.id);

    const result = await seedDemo(admin, { email, password: PASSWORD });
    expect(result).toMatchObject({ userId: data.user.id, created: false });
    const { data: after } = await admin.auth.admin.getUserById(data.user.id);
    expect(after.user.app_metadata).toMatchObject({ is_demo: true, demo_pending: false });
    expect(await countsFor(admin, data.user.id)).toEqual({ books: DEMO_BOOK_COUNT, libraries: 1, conversations: 1 });
    expect(await canSignIn(email, PASSWORD)).toBe(true);
  });

  it('rotates the password by recreating the user', async () => {
    const email = uniqueEmail('rotate');
    const first = await seedDemo(admin, { email, password: PASSWORD });
    createdIds.add(first.userId);

    const rotated = await seedDemo(admin, { email, password: NEW_PASSWORD, rotate: true });
    createdIds.add(rotated.userId);
    expect(rotated).toMatchObject({ created: true, rotated: true });
    expect(rotated.userId).not.toBe(first.userId);
    expect(await canSignIn(email, NEW_PASSWORD)).toBe(true);
    expect(await canSignIn(email, PASSWORD)).toBe(false);
    expect(await countsFor(admin, rotated.userId)).toEqual({ books: DEMO_BOOK_COUNT, libraries: 1, conversations: 1 });
    expect((await admin.auth.admin.getUserById(first.userId)).data.user).toBeNull();
  });
});
