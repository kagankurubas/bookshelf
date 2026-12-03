import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  createAnonClient,
  createServiceRoleClient,
  createSignedInFixtureUser,
  expectWriteDenied,
} from '../rls/fixtures.js';
import { seedDemo } from '../../../scripts/demo/seedDemo.js';
import { DEMO_BOOK_COUNT } from '../../../scripts/demo/demoData.js';

// The public demo account against the real local stack: RLS, the auth-table
// triggers (migration 016) and both Edge Functions, through real sessions.
// The Edge Function cases need `supabase functions serve` (see README).
const DEMO_PASSWORD = 'Demo-Test-Password-123!';
const uniqueDemoEmail = () => `demo-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;

function todayInPacific() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

async function signInDemo(email) {
  const client = createAnonClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
  expect(error).toBeNull();
  return { client, session: data.session };
}

function expectRlsRejected({ data, error }) {
  expect(data).toBeNull();
  expect(error).toMatchObject({ code: '42501' });
}

describe('demo mode', () => {
  let admin;
  let demoEmail;
  let demoId;
  let demo;
  let ids;
  const extraUsers = [];

  beforeAll(async () => {
    admin = createServiceRoleClient();
    demoEmail = uniqueDemoEmail();
    ({ userId: demoId } = await seedDemo(admin, { email: demoEmail, password: DEMO_PASSWORD }));
    ({ client: demo } = await signInDemo(demoEmail));

    // One unlinked book so a book_libraries insert can only fail on RLS.
    const { data: unlinked } = await admin.from('books').insert({ title: 'Unlinked', author: 'Nobody', user_id: demoId }).select('id').single();
    const { data: library } = await admin.from('libraries').select('id').eq('user_id', demoId).single();
    const { data: note } = await admin.from('notes').select('id, book_id').limit(1).in('book_id',
      (await admin.from('books').select('id').eq('user_id', demoId)).data.map((b) => b.id)).single();
    const { data: convo } = await admin.from('ai_conversations').select('id').eq('user_id', demoId).single();
    const { data: message } = await admin.from('ai_messages').select('id').eq('conversation_id', convo.id).limit(1).single();
    ids = { unlinkedBook: unlinked.id, library: library.id, note: note.id, book: note.book_id, conversation: convo.id, message: message.id };
  });

  afterAll(async () => {
    await Promise.all([demoId, ...extraUsers].filter(Boolean).map((id) => admin.auth.admin.deleteUser(id)));
  });

  describe('reads', () => {
    it('sees its seeded rows on every table', async () => {
      const counts = {};
      for (const table of ['libraries', 'books', 'book_libraries', 'notes', 'ai_conversations', 'ai_messages']) {
        const { data, error } = await demo.from(table).select('*');
        expect(error).toBeNull();
        counts[table] = data.length;
      }
      expect(counts).toMatchObject({ libraries: 1, books: DEMO_BOOK_COUNT + 1, book_libraries: DEMO_BOOK_COUNT, ai_conversations: 1, ai_messages: 4 });
      expect(counts.notes).toBeGreaterThan(0);
    });

    it('can call the reading stats RPCs', async () => {
      const { data, error } = await demo.rpc('get_reading_stats', { p_library_id: ids.library });
      expect(error).toBeNull();
      expect(data[0].completed_count).toBeGreaterThan(0);
      for (const [fn, args] of [
        ['get_reading_years', { p_library_id: ids.library }],
        ['get_yearly_reading_stats', { p_library_id: ids.library }],
        ['get_category_reading_stats', { p_library_id: ids.library }],
        ['get_monthly_reading_stats', { p_library_id: ids.library, p_year: new Date().getFullYear() }],
      ]) {
        expect((await demo.rpc(fn, args)).error).toBeNull();
      }
    });
  });

  describe('writes are rejected by RLS', () => {
    const inserts = () => ({
      libraries: { name: 'Hacked', user_id: demoId },
      books: { title: 'Hacked', author: 'Someone', user_id: demoId },
      book_libraries: { book_id: ids.unlinkedBook, library_id: ids.library },
      notes: { book_id: ids.book, text: 'Hacked' },
      ai_conversations: { user_id: demoId, title: 'Hacked' },
      ai_messages: { conversation_id: ids.conversation, role: 'user', content: 'Hacked' },
    });

    it.each(['libraries', 'books', 'book_libraries', 'notes', 'ai_conversations', 'ai_messages'])('rejects an insert into %s', async (table) => {
      expectRlsRejected(await demo.from(table).insert(inserts()[table]).select().single());
    });

    it('created no rows through those inserts', async () => {
      const { count } = await admin.from('books').select('id', { count: 'exact', head: true }).eq('user_id', demoId);
      expect(count).toBe(DEMO_BOOK_COUNT + 1);
      const { count: links } = await admin.from('book_libraries').select('book_id', { count: 'exact', head: true }).eq('book_id', ids.unlinkedBook);
      expect(links).toBe(0);
    });

    const updates = () => [
      ['libraries', { name: 'Hacked' }, 'id', ids.library],
      ['books', { title: 'Hacked' }, 'id', ids.book],
      ['book_libraries', { library_id: ids.library }, 'book_id', ids.book],
      ['notes', { text: 'Hacked' }, 'id', ids.note],
      ['ai_conversations', { title: 'Hacked' }, 'id', ids.conversation],
      ['ai_messages', { content: 'Hacked' }, 'id', ids.message],
    ];

    it('leaves every table unchanged after update and delete attempts', async () => {
      const before = {};
      for (const [table, , key, id] of updates()) {
        before[table] = (await admin.from(table).select('*').eq(key, id)).data;
        expect(before[table].length).toBeGreaterThan(0);
      }
      for (const [table, values, key, id] of updates()) {
        expectWriteDenied(await demo.from(table).update(values).eq(key, id).select());
        expectWriteDenied(await demo.from(table).delete().eq(key, id).select());
      }
      for (const [table, , key, id] of updates()) {
        expect((await admin.from(table).select('*').eq(key, id)).data).toEqual(before[table]);
      }
    });
  });

  describe('users who are not demo users are unaffected', () => {
    it.each([
      ['no is_demo flag', {}],
      ['is_demo false', { appMetadata: { is_demo: false } }],
      ['is_demo as the string "true"', { appMetadata: { is_demo: 'true' } }],
      ['is_demo as the string "yes"', { appMetadata: { is_demo: 'yes' } }],
      ['is_demo only in user_metadata', { userMetadata: { is_demo: true } }],
    ])('can insert, update and delete with %s', async (_label, metadata) => {
      const user = await createSignedInFixtureUser(admin, 'not-demo', metadata);
      extraUsers.push(user.id);
      const inserted = await user.client.from('libraries').insert({ name: 'Mine', user_id: user.id }).select().single();
      expect(inserted.error).toBeNull();
      const updated = await user.client.from('libraries').update({ name: 'Renamed' }).eq('id', inserted.data.id).select();
      expect(updated.data).toHaveLength(1);
      const deleted = await user.client.from('libraries').delete().eq('id', inserted.data.id).select();
      expect(deleted.data).toHaveLength(1);
    });

    it('cannot make itself a demo user through user_metadata', async () => {
      const user = await createSignedInFixtureUser(admin, 'self-demo');
      extraUsers.push(user.id);
      expect((await user.client.auth.updateUser({ data: { is_demo: true } })).error).toBeNull();
      expect((await user.client.auth.refreshSession()).error).toBeNull();
      const { error } = await user.client.from('libraries').insert({ name: 'Still mine', user_id: user.id }).select().single();
      expect(error).toBeNull();
    });
  });

  describe('the account itself is locked', () => {
    it.each([
      ['password', { password: 'Another-Password-456!' }],
      ['email', { email: 'taken-over@example.com' }],
      ['user_metadata', { data: { name: 'Hacked' } }],
    ])('rejects a change to its %s', async (_label, attributes) => {
      const { client } = await signInDemo(demoEmail);
      const { error } = await client.auth.updateUser(attributes);
      expect(error).not.toBeNull();
    });

    it('keeps the original credentials and identity after those attempts', async () => {
      await signInDemo(demoEmail);
      const { data } = await admin.auth.admin.getUserById(demoId);
      expect(data.user.email).toBe(demoEmail);
      expect(data.user.new_email ?? data.user.email_change ?? '').toBe('');
      expect(data.user.user_metadata?.name).toBeUndefined();
    });

    it('rejects MFA enrollment, while a regular user can enroll', async () => {
      const { client } = await signInDemo(demoEmail);
      expect((await client.auth.mfa.enroll({ factorType: 'totp' })).error).not.toBeNull();

      const regular = await createSignedInFixtureUser(admin, 'mfa-control');
      extraUsers.push(regular.id);
      expect((await regular.client.auth.mfa.enroll({ factorType: 'totp' })).error).toBeNull();
    });

    it('signs in repeatedly and refreshes its token', async () => {
      let last;
      for (let i = 0; i < 3; i++) last = await signInDemo(demoEmail);
      const { error } = await last.client.auth.refreshSession();
      expect(error).toBeNull();
      expect((await last.client.from('books').select('id')).data.length).toBeGreaterThan(0);
    });

    it('signing out locally leaves other demo sessions able to refresh', async () => {
      const first = await signInDemo(demoEmail);
      const second = await signInDemo(demoEmail);
      expect((await first.client.auth.signOut({ scope: 'local' })).error).toBeNull();
      expect((await second.client.auth.refreshSession()).error).toBeNull();
    });
  });

  describe('Edge Functions', () => {
    it('delete-account refuses the demo user and deletes nothing', async () => {
      const { client } = await signInDemo(demoEmail);
      const { error } = await client.functions.invoke('delete-account');
      expect(error).not.toBeNull();
      expect(error.context.status).toBe(403);
      expect(await error.context.json()).toEqual({ error: 'DEMO_ACCOUNT' });
      const { data } = await admin.auth.admin.getUserById(demoId);
      expect(data.user?.id).toBe(demoId);
      const { count } = await admin.from('books').select('id', { count: 'exact', head: true }).eq('user_id', demoId);
      expect(count).toBe(DEMO_BOOK_COUNT + 1);
    });

    it('ai-chat refuses the demo user without touching the quota or saving anything', async () => {
      const usage = async () =>
        (await admin.from('ai_daily_usage').select('request_count').eq('usage_date', todayInPacific()).maybeSingle()).data?.request_count ?? 0;
      const before = await usage();
      const { client } = await signInDemo(demoEmail);
      const { data, error } = await client.functions.invoke('ai-chat', { body: { message: 'Recommend a book', language: 'en' } });
      expect(error).toBeNull();
      expect(data).toEqual({ error: 'DEMO_AI_DISABLED' });
      expect(await usage()).toBe(before);
      const { count } = await admin.from('ai_conversations').select('id', { count: 'exact', head: true }).eq('user_id', demoId);
      expect(count).toBe(1);
    });
  });
});
