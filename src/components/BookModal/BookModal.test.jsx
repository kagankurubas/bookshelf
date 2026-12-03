import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import BookModal from './BookModal';
import i18n from '../../i18n/i18n';
import { LibrariesNotReadyError, NoLibraryError, StorageFullError } from '../../lib/saveErrors';
import { DemoReadOnlyError } from '../../lib/demoMode';

function selectedBook(overrides = {}) {
  return {
    id: 'b1',
    title: 'Suç ve Ceza',
    author: 'Dostoyevski',
    publisher: '',
    rating: 0,
    category: 'Klasik Edebiyat',
    tags: [],
    status: 'Okunuyor',
    dateStarted: '',
    dateFinished: '',
    coverImage: '',
    isbn: '',
    pageCount: null,
    notesList: [],
    libraryIds: ['lib-1'],
    ...overrides,
  };
}

function renderModal(overrides = {}) {
  const handlers = {
    onClose: vi.fn(),
    onSave: vi.fn().mockResolvedValue({}),
    selectedBook: null,
    libraries: [{ id: 'lib-1', name: 'Ana Kitaplık', isDefault: true }],
    ...overrides,
  };
  render(<BookModal {...handlers} />);
  return handlers;
}

function save() {
  fireEvent.click(screen.getByRole('button', { name: /Kaydet/ }));
}

describe('BookModal notes', () => {
  it('renders existing notes from selectedBook.notesList', () => {
    renderModal({
      selectedBook: selectedBook({
        notesList: [{ id: 'n1', text: 'harika bir final', date: '1 Ocak 2026' }],
      }),
    });

    expect(screen.getByText('harika bir final')).toBeInTheDocument();
    expect(screen.getByText('1 Ocak 2026')).toBeInTheDocument();
  });

  it('adds a new note (no id) and includes it in onSave on Save', async () => {
    const handlers = renderModal({ selectedBook: selectedBook() });

    fireEvent.change(screen.getByPlaceholderText('Bir not yaz...'), {
      target: { value: 'yeni not' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ekle' }));

    save();

    await waitFor(() => expect(handlers.onSave).toHaveBeenCalled());
    const [bookData] = handlers.onSave.mock.calls[0];
    expect(bookData.notesList).toHaveLength(1);
    expect(bookData.notesList[0]).toMatchObject({ text: 'yeni not' });
    expect(bookData.notesList[0].id).toBeUndefined();
  });

  it('ignores whitespace-only note text on Add', () => {
    renderModal({ selectedBook: selectedBook() });

    fireEvent.change(screen.getByPlaceholderText('Bir not yaz...'), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ekle' }));

    expect(screen.getByText('Henüz not yok')).toBeInTheDocument();
  });

  it('edits an existing note, keeping its id and updating its text on Save', async () => {
    const handlers = renderModal({
      selectedBook: selectedBook({
        notesList: [{ id: 'n1', text: 'eski metin', date: '1 Ocak 2026' }],
      }),
    });

    fireEvent.click(screen.getByRole('button', { name: 'Notu düzenle' }));
    const textarea = screen.getByDisplayValue('eski metin');
    fireEvent.change(textarea, { target: { value: 'güncel metin' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    save();

    await waitFor(() =>
      expect(handlers.onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          notesList: [{ id: 'n1', text: 'güncel metin', date: '1 Ocak 2026' }],
        })
      )
    );
  });

  it('keeps editing the right note when an earlier note in the list is deleted mid-edit', async () => {
    const handlers = renderModal({
      selectedBook: selectedBook({
        notesList: [
          { id: 'n1', text: 'birinci not', date: '1 Ocak 2026' },
          { id: 'n2', text: 'ikinci not', date: '2 Ocak 2026' },
        ],
      }),
    });

    // Start editing the second note (index 1) ...
    const editButtons = screen.getAllByRole('button', { name: 'Notu düzenle' });
    fireEvent.click(editButtons[1]);
    expect(screen.getByDisplayValue('ikinci not')).toBeInTheDocument();

    // ... then delete the first note, which shifts everyone after it down
    // by one array index. The edit must stay attached to the second note by
    // identity (id), not by its now-stale position.
    fireEvent.click(screen.getByRole('button', { name: 'Notu sil' }));
    expect(screen.getByDisplayValue('ikinci not')).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('ikinci not'), { target: { value: 'güncellendi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    save();

    await waitFor(() =>
      expect(handlers.onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          notesList: [{ id: 'n2', text: 'güncellendi', date: '2 Ocak 2026' }],
        })
      )
    );
  });

  it('deletes an existing note, dropping it from onSave on Save', async () => {
    const handlers = renderModal({
      selectedBook: selectedBook({
        notesList: [{ id: 'n1', text: 'silinecek not', date: '1 Ocak 2026' }],
      }),
    });

    fireEvent.click(screen.getByRole('button', { name: 'Notu sil' }));
    save();

    await waitFor(() =>
      expect(handlers.onSave).toHaveBeenCalledWith(expect.objectContaining({ notesList: [] }))
    );
  });

  it('enables the Save button on a note change alone, with nothing else edited', () => {
    renderModal({
      selectedBook: selectedBook({
        notesList: [{ id: 'n1', text: 'not', date: '1 Ocak 2026' }],
      }),
    });

    expect(screen.getByRole('button', { name: /Kaydet/ })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Notu sil' }));

    expect(screen.getByRole('button', { name: /Kaydet/ })).not.toBeDisabled();
  });
});

describe('BookModal cover', () => {
  it('falls back to the Add Cover state when the cover fails to load', () => {
    renderModal({ selectedBook: selectedBook({ coverImage: 'https://covers.openlibrary.org/b/isbn/9780000000000-L.jpg' }) });

    fireEvent.error(screen.getByRole('img', { name: 'Kapak Önizleme' }));

    expect(screen.queryByRole('img', { name: 'Kapak Önizleme' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Kapak Ekle/ })).toBeInTheDocument();
  });

  it('returns to the URL input with the pasted text kept when a new cover URL fails to load', () => {
    renderModal({ selectedBook: selectedBook() });

    fireEvent.click(screen.getByRole('button', { name: /Kapak Ekle/ }));
    fireEvent.change(screen.getByLabelText(/kapak/i), { target: { value: 'https://example.com/not-an-image' } });
    fireEvent.error(screen.getByRole('img', { name: 'Kapak Önizleme' }));

    expect(screen.getByLabelText(/kapak/i)).toHaveValue('https://example.com/not-an-image');
  });
});

describe('BookModal while libraries load', () => {
  function fillTitleAndAuthor() {
    fireEvent.change(screen.getByLabelText('Kitap Adı (Örn: Suç ve Ceza)'), { target: { value: 'Dune' } });
    fireEvent.change(screen.getByPlaceholderText('Yazar Adı Seç veya Yaz'), { target: { value: 'Herbert' } });
  }

  it('keeps Save disabled and explains why until the libraries have loaded', () => {
    const handlers = renderModal({ libraries: [], librariesLoading: true });
    fillTitleAndAuthor();

    const saveButton = screen.getByRole('button', { name: 'Kitabı Kaydet' });
    expect(saveButton).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Kitaplıkların yükleniyor');

    fireEvent.click(saveButton);
    expect(handlers.onSave).not.toHaveBeenCalled();
  });

  it('allows Save once the libraries have loaded', async () => {
    const handlers = renderModal({ librariesLoading: false });
    fillTitleAndAuthor();

    expect(screen.queryByText(/Kitaplıkların yükleniyor/)).not.toBeInTheDocument();
    save();

    await waitFor(() => expect(handlers.onSave).toHaveBeenCalled());
  });
});

describe('BookModal without any library', () => {
  const newLibrary = { id: 'lib-new', name: 'Kitaplığım', shelfCount: 2, isDefault: true };

  // Stands in for App: the created library flows back in through the
  // libraries prop, as it does from useLibraries.
  function ModalWithLibraryState({ onCreateLibrary, ...props }) {
    const [libraries, setLibraries] = useState([]);
    const createAndStore = async (name) => {
      const created = await onCreateLibrary(name);
      setLibraries([created]);
      return created;
    };
    return <BookModal {...props} libraries={libraries} librariesLoading={false} onCreateLibrary={createAndStore} />;
  }

  function renderWithoutLibraries(overrides = {}) {
    const handlers = {
      onClose: vi.fn(),
      onSave: vi.fn().mockResolvedValue({}),
      onCreateLibrary: vi.fn().mockResolvedValue(newLibrary),
      selectedBook: null,
      ...overrides,
    };
    render(<ModalWithLibraryState {...handlers} />);
    return handlers;
  }

  function fillTitleAndAuthor() {
    fireEvent.change(screen.getByLabelText('Kitap Adı (Örn: Suç ve Ceza)'), { target: { value: 'Dune' } });
    fireEvent.change(screen.getByPlaceholderText('Yazar Adı Seç veya Yaz'), { target: { value: 'Herbert' } });
  }

  it('explains there is no library, offers a pre-filled name and keeps Save disabled', () => {
    const handlers = renderWithoutLibraries();
    fillTitleAndAuthor();

    expect(screen.getByText('Henüz bir kitaplığın yok. Kitabı kaydetmek için önce bir kitaplık oluştur.')).toBeInTheDocument();
    expect(screen.getByLabelText('Yeni kitaplığın adı')).toHaveValue('Kitaplığım');
    expect(screen.queryByText(/Kitaplıkların yükleniyor/)).not.toBeInTheDocument();

    const saveButton = screen.getByRole('button', { name: 'Kitabı Kaydet' });
    expect(saveButton).toBeDisabled();
    fireEvent.click(saveButton);
    expect(handlers.onSave).not.toHaveBeenCalled();
  });

  it('creates the library in place, selects it and keeps what was typed', async () => {
    const handlers = renderWithoutLibraries();
    fillTitleAndAuthor();

    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }));

    const chip = await screen.findByRole('button', { name: /Kitaplığım/ });
    expect(handlers.onCreateLibrary).toHaveBeenCalledWith('Kitaplığım');
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Kitap Adı (Örn: Suç ve Ceza)')).toHaveValue('Dune');
    expect(screen.getByPlaceholderText('Yazar Adı Seç veya Yaz')).toHaveValue('Herbert');

    const saveButton = screen.getByRole('button', { name: 'Kitabı Kaydet' });
    expect(saveButton).toBeEnabled();
    fireEvent.click(saveButton);
    await waitFor(() => expect(handlers.onSave).toHaveBeenCalled());
    expect(handlers.onSave.mock.calls[0][0]).toMatchObject({ title: 'Dune', libraryIds: ['lib-new'] });
  });

  it('uses the edited name when the user changes it', async () => {
    const handlers = renderWithoutLibraries({
      onCreateLibrary: vi.fn().mockResolvedValue({ ...newLibrary, name: 'Yazlık' }),
    });

    fireEvent.change(screen.getByLabelText('Yeni kitaplığın adı'), { target: { value: '  Yazlık ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }));

    await screen.findByRole('button', { name: /Yazlık/ });
    expect(handlers.onCreateLibrary).toHaveBeenCalledWith('Yazlık');
  });

  it('refuses an empty name without calling onCreateLibrary', () => {
    const handlers = renderWithoutLibraries();

    fireEvent.change(screen.getByLabelText('Yeni kitaplığın adı'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Kitaplık adı boş olamaz.');
    expect(handlers.onCreateLibrary).not.toHaveBeenCalled();
  });

  it('shows a failed creation inside the dialog, not in a browser alert, keeping the input', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handlers = renderWithoutLibraries({ onCreateLibrary: vi.fn().mockRejectedValue(new Error('insert failed')) });
    fillTitleAndAuthor();

    fireEvent.click(screen.getByRole('button', { name: 'Oluştur' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Kitaplık oluşturulurken bir hata oluştu.');
    expect(alertSpy).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Kitap Adı (Örn: Suç ve Ceza)')).toHaveValue('Dune');
    expect(screen.getByLabelText('Yeni kitaplığın adı')).toHaveValue('Kitaplığım');
    expect(handlers.onClose).not.toHaveBeenCalled();
    alertSpy.mockRestore();
    consoleError.mockRestore();
  });

  it('pre-fills the English default name for an English interface', async () => {
    await i18n.changeLanguage('en');
    try {
      renderWithoutLibraries();
      expect(screen.getByLabelText('New library name')).toHaveValue('My Library');
      expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('tr');
    }
  });
});

describe('BookModal save errors', () => {
  const rlsError = {
    code: '42501',
    message: 'new row violates row-level security policy for table "book_libraries"',
    details: null,
    hint: null,
  };

  function fillAndSave(handlers) {
    fireEvent.change(screen.getByLabelText('Kitap Adı (Örn: Suç ve Ceza)'), { target: { value: 'Dune' } });
    fireEvent.change(screen.getByPlaceholderText('Yazar Adı Seç veya Yaz'), { target: { value: 'Herbert' } });
    save();
    return waitFor(() => expect(handlers.onSave).toHaveBeenCalled());
  }

  function expectInputKept(handlers) {
    expect(screen.getByLabelText('Kitap Adı (Örn: Suç ve Ceza)')).toHaveValue('Dune');
    expect(screen.getByPlaceholderText('Yazar Adı Seç veya Yaz')).toHaveValue('Herbert');
    expect(handlers.onClose).not.toHaveBeenCalled();
  }

  it('asks to check the connection only for a network failure, keeping the input', async () => {
    const handlers = renderModal({ onSave: vi.fn().mockRejectedValue({ code: '', message: 'TypeError: Load failed' }) });
    await fillAndSave(handlers);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Kaydedilemedi. Bağlantını kontrol edip tekrar dene; girdiğin bilgiler duruyor.');
    expectInputKept(handlers);
  });

  it('says the server refused a rejected save, without the raw error, connection advice or retry advice', async () => {
    const handlers = renderModal({ onSave: vi.fn().mockRejectedValue(rlsError) });
    await fillAndSave(handlers);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Bu kitap kaydedilemedi: sunucu kaydı kabul etmedi. Girdiğin bilgiler duruyor.');
    for (const leaked of ['42501', 'row-level', 'book_libraries', 'policy']) {
      expect(alert.textContent).not.toContain(leaked);
    }
    expect(alert.textContent).not.toMatch(/bağlantı/i);
    expect(alert.textContent).not.toMatch(/tekrar dene/i);
    expectInputKept(handlers);
  });

  it('asks for a library first when the save comes back without one', async () => {
    const handlers = renderModal({ onSave: vi.fn().mockRejectedValue(new NoLibraryError()) });
    await fillAndSave(handlers);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Kitabı kaydetmek için önce bir kitaplık oluştur. Girdiğin bilgiler duruyor.');
    expect(alert.textContent).not.toMatch(/bağlantı/i);
    expectInputKept(handlers);
  });

  it('says the demo is read-only when the demo account tries to save', async () => {
    const handlers = renderModal({ onSave: vi.fn().mockRejectedValue(new DemoReadOnlyError()) });
    await fillAndSave(handlers);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Bu demo salt okunur, bu yüzden değişiklik kaydedilmedi.');
    expectInputKept(handlers);
  });

  it('asks to save again in a moment when the libraries had not loaded', async () => {
    const handlers = renderModal({ onSave: vi.fn().mockRejectedValue(new LibrariesNotReadyError()) });
    await fillAndSave(handlers);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Kitaplıkların henüz yüklenmedi; birazdan yeniden kaydet. Girdiğin bilgiler duruyor.');
    expect(alert.textContent).not.toMatch(/bağlantı/i);
    expectInputKept(handlers);
  });

  it('calls a stale-clock JWT rejection a temporary problem worth retrying, keeping the input', async () => {
    const jwtFuture = { code: 'PGRST303', message: 'JWT issued at future', details: null, hint: null };
    const handlers = renderModal({ onSave: vi.fn().mockRejectedValue(jwtFuture) });
    await fillAndSave(handlers);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Geçici bir sorun oluştu. Birkaç saniye sonra tekrar dene; girdiğin bilgiler duruyor.');
    expect(alert.textContent).not.toMatch(/PGRST303|JWT|bağlantı/i);
    expectInputKept(handlers);
  });

  it('shows the temporary-problem message in English for an English interface', async () => {
    await i18n.changeLanguage('en');
    try {
      const handlers = renderModal({ onSave: vi.fn().mockRejectedValue({ code: 'PGRST303', message: 'JWT issued at future' }) });
      fireEvent.change(screen.getByLabelText('Book Title (e.g. Crime and Punishment)'), { target: { value: 'Dune' } });
      fireEvent.change(screen.getByPlaceholderText('Pick or type an author name'), { target: { value: 'Herbert' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Book' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Something went wrong for a moment. Try again in a few seconds - what you entered is still here.');
      expect(screen.getByLabelText('Book Title (e.g. Crime and Punishment)')).toHaveValue('Dune');
      expect(handlers.onClose).not.toHaveBeenCalled();
    } finally {
      await i18n.changeLanguage('tr');
    }
  });

  it('shows the rejected message in English for an English interface', async () => {
    await i18n.changeLanguage('en');
    try {
      const handlers = renderModal({ onSave: vi.fn().mockRejectedValue(rlsError) });
      fireEvent.change(screen.getByLabelText('Book Title (e.g. Crime and Punishment)'), { target: { value: 'Dune' } });
      fireEvent.change(screen.getByPlaceholderText('Pick or type an author name'), { target: { value: 'Herbert' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Book' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent("This book couldn't be saved: the server didn't accept it. What you entered is still here.");
      expect(alert.textContent).not.toMatch(/connection|try again|42501/i);
      expect(handlers.onClose).not.toHaveBeenCalled();
    } finally {
      await i18n.changeLanguage('tr');
    }
  });

describe('BookModal when the device is full', () => {
  it('says the device storage is full, not that the server refused, keeping the input', async () => {
    const handlers = renderModal({ onSave: vi.fn().mockRejectedValue(new StorageFullError()) });
    fireEvent.change(screen.getByLabelText('Kitap Adı (Örn: Suç ve Ceza)'), { target: { value: 'Dune' } });
    fireEvent.change(screen.getByPlaceholderText('Yazar Adı Seç veya Yaz'), { target: { value: 'Herbert' } });
    save();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Cihaz depolaması dolu; kitap bu cihazda bekletilemedi. Biraz yer açıp tekrar dene; girdiğin bilgiler duruyor.');
    expect(alert.textContent).not.toMatch(/sunucu|bağlantı/i);
    expect(screen.getByLabelText('Kitap Adı (Örn: Suç ve Ceza)')).toHaveValue('Dune');
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it('says so in English for an English interface', async () => {
    await i18n.changeLanguage('en');
    try {
      renderModal({ onSave: vi.fn().mockRejectedValue(new StorageFullError()) });
      fireEvent.change(screen.getByLabelText('Book Title (e.g. Crime and Punishment)'), { target: { value: 'Dune' } });
      fireEvent.change(screen.getByPlaceholderText('Pick or type an author name'), { target: { value: 'Herbert' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Book' }));

      expect(await screen.findByRole('alert')).toHaveTextContent("Your device storage is full, so the book couldn't be kept on this device.");
    } finally {
      await i18n.changeLanguage('tr');
    }
  });
});
});
