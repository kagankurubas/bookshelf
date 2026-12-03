// Creates the public demo user (once) and replaces its data with the sample
// set. Never updates an existing demo user: migration 016's trigger rejects
// any change to its email, password or user_metadata, even from the Admin
// API. Changing the password is the separate `rotate` path, which deletes and
// recreates the user.
import { DEMO_LIBRARY, demoBooks, demoConversation } from './demoData.js';
import { isDemoUser } from '../../src/lib/demoMode.js';

export class DemoSeedError extends Error {}

// Set by this script on a user it created but hasn't flagged yet, so a run
// that died in between can finish the job instead of refusing the account.
const isPendingDemo = (user) => user?.app_metadata?.demo_pending === true;

async function findUserByEmail(admin, email) {
  const wanted = email.toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const match = data.users.find((user) => user.email?.toLowerCase() === wanted);
    if (match) return match;
    if (data.users.length < 1000) return null;
  }
}

// GoTrue updates the new row again while creating it (identity data into
// user_metadata), which the trigger would reject if the row were already
// flagged; so the flag is set in a second step, once creation is done.
async function createDemoUser(admin, email, password) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { demo_pending: true },
  });
  if (error) throw error;
  return flagAsDemo(admin, data.user);
}

async function flagAsDemo(admin, user) {
  const { data, error } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: { is_demo: true, demo_pending: false },
  });
  if (error) throw error;
  return data.user;
}

const throwIfError = ({ error }) => {
  if (error) throw error;
};

async function replaceData(admin, userId, now) {
  // Children (book_libraries, notes, ai_messages) go through the cascades.
  throwIfError(await admin.from('ai_conversations').delete().eq('user_id', userId));
  throwIfError(await admin.from('books').delete().eq('user_id', userId));
  throwIfError(await admin.from('libraries').delete().eq('user_id', userId));

  const { data: library, error: libraryError } = await admin
    .from('libraries')
    .insert({ ...DEMO_LIBRARY, user_id: userId })
    .select('id')
    .single();
  if (libraryError) throw libraryError;

  const seeds = demoBooks(now);
  const { data: books, error: booksError } = await admin
    .from('books')
    .insert(seeds.map((seed) => ({ ...seed.columns, user_id: userId })))
    .select('id, title');
  if (booksError) throw booksError;

  const idByTitle = new Map(books.map((book) => [book.title, book.id]));
  throwIfError(await admin.from('book_libraries').insert(books.map((book) => ({ book_id: book.id, library_id: library.id }))));
  const notes = seeds.flatMap((seed) => seed.notes.map((text) => ({ book_id: idByTitle.get(seed.columns.title), text })));
  if (notes.length) throwIfError(await admin.from('notes').insert(notes));

  const conversation = demoConversation(now);
  const { data: convo, error: convoError } = await admin
    .from('ai_conversations')
    .insert({ user_id: userId, title: conversation.title, created_at: conversation.created_at })
    .select('id')
    .single();
  if (convoError) throw convoError;
  throwIfError(await admin.from('ai_messages').insert(conversation.messages.map((m) => ({ ...m, conversation_id: convo.id }))));

  return { books: books.length, notes: notes.length, conversations: 1 };
}

// `admin` must be a service-role client. Returns what it did, for the CLI.
export async function seedDemo(admin, { email, password, rotate = false, now = new Date() }) {
  if (!email) throw new DemoSeedError('A demo email is required.');

  let user = await findUserByEmail(admin, email);
  if (user && isPendingDemo(user) && !isDemoUser(user)) {
    user = await flagAsDemo(admin, user);
  }
  if (user && !isDemoUser(user)) {
    throw new DemoSeedError(`${email} belongs to an account that is not flagged as demo; refusing to touch it.`);
  }

  let created = false;
  if (rotate) {
    if (!password) throw new DemoSeedError('Rotation needs the new demo password.');
    if (user) {
      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error) throw error;
    }
    user = null;
  }
  if (!user) {
    if (!password) throw new DemoSeedError('Creating the demo user needs a demo password.');
    user = await createDemoUser(admin, email, password);
    created = true;
  }

  const counts = await replaceData(admin, user.id, now);
  return { userId: user.id, created, rotated: rotate, ...counts };
}
