// Sample data for the public demo account: public-domain classics only, no
// personal data. Dates are relative to `now` so the stats, yearly chart and
// Reading Calendar always have something to show.

const DAY_MS = 24 * 60 * 60 * 1000;

const isoDate = (now, daysAgo) => new Date(now.getTime() - daysAgo * DAY_MS).toISOString().slice(0, 10);

// [title, author, category, status, rating, pages, startedDaysAgo, finishedDaysAgo, extras]
const BOOKS = [
  ['Pride and Prejudice', 'Jane Austen', 'Klasik Edebiyat', 'Tamamlandı', 5, 432, 400, 380, { isFavorite: true, tags: ['romance'] }],
  ['Frankenstein', 'Mary Shelley', 'Bilim Kurgu', 'Tamamlandı', 4, 280, 330, 318, { tags: ['gothic'] }],
  ['The Adventures of Sherlock Holmes', 'Arthur Conan Doyle', 'Kurgu', 'Tamamlandı', 5, 307, 270, 250, { tags: ['mystery'] }],
  ['Jane Eyre', 'Charlotte Brontë', 'Klasik Edebiyat', 'Tamamlandı', 4, 532, 220, 195, {}],
  ['The Time Machine', 'H. G. Wells', 'Bilim Kurgu', 'Tamamlandı', 4, 118, 160, 155, {}],
  ['Dracula', 'Bram Stoker', 'Kurgu', 'Tamamlandı', 3, 418, 130, 112, { tags: ['gothic'] }],
  ["Alice's Adventures in Wonderland", 'Lewis Carroll', 'Fantastik Kurgu', 'Tamamlandı', 5, 96, 80, 77, { isFavorite: true }],
  ['The Picture of Dorian Gray', 'Oscar Wilde', 'Klasik Edebiyat', 'Tamamlandı', 4, 254, 48, 40, {}],
  ['The Art of War', 'Sun Tzu', 'Felsefe', 'Tamamlandı', 3, 68, 12, 9, {}],
  ['Crime and Punishment', 'Fyodor Dostoevsky', 'Klasik Edebiyat', 'Okunuyor', 0, 671, 20, null, {}],
  ['Meditations', 'Marcus Aurelius', 'Felsefe', 'Okunuyor', 0, 254, 6, null, { tags: ['stoicism'] }],
  ['Moby-Dick', 'Herman Melville', 'Klasik Edebiyat', 'Yarıda Bırakıldı', 2, 635, 300, null, {}],
  ['Walden', 'Henry David Thoreau', 'Kurgu Dışı', 'Yarıda Bırakıldı', 0, 352, 90, null, {}],
  ['The Odyssey', 'Homer', 'Klasik Edebiyat', 'Başlanmadı', 0, 541, null, null, { tags: ['epic'] }],
  ['Anna Karenina', 'Leo Tolstoy', 'Klasik Edebiyat', 'Başlanmadı', 0, 864, null, null, {}],
];

export const DEMO_BOOK_COUNT = BOOKS.length;

const NOTES = {
  Frankenstein: ['The creature is far more sympathetic than I expected.'],
  'The Picture of Dorian Gray': ['Every chapter has a line worth underlining.', 'Compare with Jekyll and Hyde.'],
  Meditations: ['Book II so far: short entries, good for reading before bed.'],
};

const SHELF_COUNT = 2;
const PER_ROW = Math.ceil(BOOKS.length / SHELF_COUNT);

export const DEMO_LIBRARY = { name: 'Kitaplığım', shelf_count: SHELF_COUNT, is_default: true };

export function demoBooks(now) {
  return BOOKS.map(([title, author, category, status, rating, pageCount, started, finished, extras], index) => ({
    columns: {
      title,
      author,
      category,
      status,
      rating,
      page_count: pageCount,
      date_started: started == null ? null : isoDate(now, started),
      date_finished: finished == null ? null : isoDate(now, finished),
      is_favorite: Boolean(extras.isFavorite),
      tags: extras.tags ?? [],
      shelf_row: Math.floor(index / PER_ROW),
      slot_index: index % PER_ROW,
    },
    notes: NOTES[title] ?? [],
  }));
}

export function demoConversation(now) {
  const at = (minutesAgo) => new Date(now.getTime() - 3 * DAY_MS - minutesAgo * 60 * 1000).toISOString();
  return {
    title: 'What should I read after Frankenstein?',
    created_at: at(10),
    messages: [
      { role: 'user', content: 'I loved Frankenstein and Dracula. What should I read next?', created_at: at(10) },
      {
        role: 'assistant',
        content:
          'Since you enjoyed the gothic mood of Frankenstein and Dracula, try "The Strange Case of Dr Jekyll and Mr Hyde" by Robert Louis Stevenson: short, eerie, and about another experiment gone wrong. You rated The Picture of Dorian Gray highly too, and the two make a great pair.',
        created_at: at(9),
      },
      { role: 'user', content: 'Something even shorter for a weekend?', created_at: at(8) },
      {
        role: 'assistant',
        content:
          '"The Turn of the Screw" by Henry James is a quick, unsettling ghost story you can finish in a weekend. If you want a break from gothic, "The Time Machine" showed you like Wells, so "The Invisible Man" is another short pick.',
        created_at: at(7),
      },
    ],
  };
}
