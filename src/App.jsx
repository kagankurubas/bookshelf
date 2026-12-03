import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import BookModal from './components/BookModal/BookModal';
import BookSearch from './components/BookSearch/BookSearch';
import AppHeader from './components/AppHeader/AppHeader';
import LibraryToolbar from './components/LibraryToolbar/LibraryToolbar';
import PageTitle from './components/PageTitle/PageTitle';
import CardsView from './components/CardsView/CardsView';
import TableView from './components/TableView/TableView';
import ShelfView from './components/ShelfView/ShelfView';
import AddChoiceModal from './components/AddChoiceModal/AddChoiceModal';
import AuthGate from './components/AuthGate/AuthGate';
import OfflineBanner from './components/OfflineBanner/OfflineBanner';
import DemoBanner from './components/DemoBanner/DemoBanner';
import ReadingStats from './components/ReadingStats/ReadingStats';
import { StarIcon, SparkleIcon } from './components/icons/Icons';
import { useAuth } from './hooks/useAuth';
import { useAuthRedirectError } from './hooks/useAuthRedirectError';
import { useBooks } from './hooks/useBooks';
import { useLibraries } from './hooks/useLibraries';
import { useReadingStats } from './hooks/useReadingStats';
import { useAddBookFlow } from './hooks/useAddBookFlow';
import { useShelfDnd } from './hooks/useShelfDnd';
import { useBookFilters } from './hooks/useBookFilters';
import { useLibrary } from './hooks/useLibrary';
import { useOfflineBookQueue } from './hooks/useOfflineBookQueue';
import { DemoReadOnlyError } from './lib/demoMode';
import './App.css';

// Feature-specific UI, only needed once its flow opens - kept out of the
// initial page load.
const BarcodeScanner = lazy(() => import('./components/BarcodeScanner/BarcodeScanner'));
const BatchScanner = lazy(() => import('./components/BatchScanner/BatchScanner'));
const SettingsModal = lazy(() => import('./components/SettingsModal/SettingsModal'));
const DashboardPage = lazy(() => import('./components/DashboardPage/DashboardPage'));
const AiChatDrawer = lazy(() => import('./components/AiChatDrawer/AiChatDrawer'));

function App() {
  const { t } = useTranslation();
  const { user, isDemo, loading: authLoading, signIn, signUp, signOut } = useAuth();
  const [redirectError, clearRedirectError] = useAuthRedirectError();
  const [accountDeletedNotice, setAccountDeletedNotice] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const {
    books,
    loading: booksLoading,
    error: booksError,
    addBook,
    editBook,
    deleteBook,
    updateBookPosition,
    refetchBooks,
  } = useBooks(user?.id, { readOnly: isDemo });
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);

  const {
    libraries,
    loading: librariesLoading,
    error: librariesError,
    createLibrary,
    updateLibrary,
    deleteLibrary: deleteLibraryRow,
    refetchLibraries,
  } = useLibraries(user?.id, { readOnly: isDemo });

  // useLibrary's mutators need refreshStats to refresh reading stats after a
  // success, but refreshStats comes from useReadingStats, which itself needs
  // the activeLibraryId that useLibrary produces - we break the circular
  // dependency with a ref: the function passed to useLibrary always reads the
  // readingStats assigned on the latest render, and mutators are only ever
  // called from a user interaction (after render has finished).
  const readingStatsRef = useRef(null);
  const library = useLibrary({
    libraries,
    librariesLoading,
    addBook,
    editBook,
    deleteBook,
    refetchBooks,
    deleteLibrary: deleteLibraryRow,
    refreshStats: () => readingStatsRef.current?.refetchStats(),
  });
  const { activeLibraryId, activeLibrary } = library;
  const readingStats = useReadingStats(activeLibraryId);
  useEffect(() => {
    readingStatsRef.current = readingStats;
  });

  // The whole orchestration of the offline book-add queue (isOnline, queue
  // count, flush, add-directly-vs-queue decision) lives in
  // useOfflineBookQueue - App.jsx only injects which addBook variant
  // (single/without stats) to use and when to consider things "ready" (so a
  // flush isn't attempted before library data has loaded).
  const { isOnline, queuedCount, failedCount, addOrQueueBook, countUnsentForSignOut, discardQueue } = useOfflineBookQueue({
    userId: user?.id,
    libraries,
    addBook: library.addBook,
    addBookForSync: library.addBookWithoutStatsRefresh,
    refreshStats: library.refreshStats,
    isReady: Boolean(user) && !booksLoading && !librariesLoading,
    readOnly: isDemo,
  });

  const [newLibraryName, setNewLibraryName] = useState('');
  const [isAddingLibrary, setIsAddingLibrary] = useState(false);
  const [libraryNameError, setLibraryNameError] = useState(null);

  const [activeView, setActiveView] = useState('cards');

  const bookFilters = useBookFilters(books, activeLibraryId);

  // Get the active library's shelf row count (no more fixed capacity)
  const shelfCount = activeLibrary?.shelfCount || 2;

  const shelfDnd = useShelfDnd(books, activeLibraryId, shelfCount, updateLibrary, updateBookPosition);
  const addFlow = useAddBookFlow(shelfDnd.draggedBookId, isOnline);

  const renderStars = (rating) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
      {Array.from({ length: rating }).map((_, i) => <StarIcon key={i} />)}
    </span>
  );

  const currentLibraryBooks = books.filter(book => book.libraryIds.includes(activeLibraryId));

  // A write the demo account refused gets the demo message, not the generic
  // failure one.
  const alertWriteError = (err, messageKey) => {
    alert(t(err instanceof DemoReadOnlyError ? 'demo.readOnly' : messageKey));
  };

  const handleSaveBook = async (bookData) => {
    try {
      if (bookData.id) {
        await library.editBook(bookData.id, bookData);
      } else {
        const libraryIds = bookData.libraryIds && bookData.libraryIds.length ? bookData.libraryIds : [activeLibraryId];

        await addOrQueueBook({
          ...bookData,
          libraryIds,
          shelfRow: 0,
          slotIndex: shelfDnd.countBooksInRow(activeLibraryId, 0),
        });
      }
      addFlow.clearSelectedBook();
    } catch (err) {
      console.error(err);
      // BookModal catches this error and shows its own inline message while
      // keeping the form open - no separate alert() here.
      throw err;
    }
  };

  const handleDeleteBook = async (e, id) => {
    e.stopPropagation();
    try {
      await library.deleteBook(id);
    } catch (err) {
      console.error(err);
      alertWriteError(err, 'alerts.deleteBookError');
    }
  };

  const handleCreateLibrary = async (e) => {
    e.preventDefault();
    if (!newLibraryName.trim()) {
      setLibraryNameError(t('toolbar.nameRequired'));
      return;
    }
    try {
      const newLib = await createLibrary({ name: newLibraryName.trim(), shelfCount: 2 });
      library.setActiveLibraryId(newLib.id);
      setNewLibraryName('');
      setIsAddingLibrary(false);
      setLibraryNameError(null);
    } catch (err) {
      console.error(err);
      alertWriteError(err, 'alerts.createLibraryError');
    }
  };

  // From the book dialog, a library created while another tab already made
  // the default one should reuse that default rather than add a second.
  const handleCreateLibraryFromBookModal = async (name) => {
    const newLib = await createLibrary({ name, ifDefaultExists: 'useExisting' });
    library.setActiveLibraryId(newLib.id);
    return newLib;
  };

  // The sign-out button is the only path that discards the offline queue,
  // after confirming; an expired session keeps it for the same user.
  const handleSignOut = async () => {
    const unsentCount = await countUnsentForSignOut().catch(() => 0);
    if (unsentCount > 0) {
      if (!window.confirm(t('auth.signOutDiscardQueued', { count: unsentCount }))) return;
      // Signing out still goes ahead if the queue can't be cleared: the
      // records keep their owner, and a different user's sign-in drops them.
      await discardQueue().catch((err) => console.error(err));
    }
    await signOut();
  };

  const handleDeleteLibrary = async (libId) => {
    try {
      await library.deleteLibrary(libId);
    } catch (err) {
      console.error(err);
      alertWriteError(err, 'alerts.deleteLibraryError');
    }
  };

  return (
    <>
      <OfflineBanner isOnline={isOnline} queuedCount={queuedCount} failedCount={failedCount} />
      <AuthGate
        authLoading={authLoading}
        user={user}
        onSignIn={signIn}
        onSignUp={signUp}
        redirectError={redirectError}
        accountDeletedNotice={accountDeletedNotice}
      >
        {/* JSX children are evaluated eagerly regardless of what AuthGate
            ends up rendering, and this subtree reads user.email/user.id -
            guarded here too so it's never constructed while user is null. */}
        {user && (
          <div className="main-container" onDragEnd={shelfDnd.handleDragEnd}>
            {booksLoading || librariesLoading ? (
              <p className="app-loading-text">{t('app.loading')}</p>
            ) : booksError || librariesError ? (
              <div className="app-load-error">
                <p>{t('app.loadError')}</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => { refetchBooks(); refetchLibraries(); }}
                >
                  {t('app.retry')}
                </button>
              </div>
            ) : (
              <>
                {isDemo && <DemoBanner />}

                <AppHeader
                  activeView={activeView}
                  onChangeView={setActiveView}
                  userEmail={user.email}
                  onSignOut={handleSignOut}
                  onOpenSettings={() => setIsSettingsOpen(true)}
                />

                {isSettingsOpen && (
                  <Suspense fallback={null}>
                    <SettingsModal
                      userEmail={user.email}
                      isDemo={isDemo}
                      books={books}
                      addBook={addBook}
                      libraries={libraries}
                      onClose={() => setIsSettingsOpen(false)}
                      onAccountDeleted={() => {
                        setIsSettingsOpen(false);
                        // Account deletion is unrelated to the verification-link error -
                        // but redirectError can stay in memory for this tab's whole
                        // lifetime (e.g. user landed with an invalid link, then signed in
                        // and deleted their account). Since the two aren't meaningful
                        // together, we clear it deliberately, otherwise AuthScreen would
                        // show two stacked messages.
                        clearRedirectError();
                        setAccountDeletedNotice(true);
                      }}
                    />
                  </Suspense>
                )}

                <PageTitle view={activeView} />

                <LibraryToolbar
                  libraries={libraries}
                  activeLibraryId={activeLibraryId}
                  onChangeActiveLibrary={library.setActiveLibraryId}
                  isAddingLibrary={isAddingLibrary}
                  onStartAddingLibrary={() => { setIsAddingLibrary(true); setLibraryNameError(null); }}
                  onCancelAddingLibrary={() => { setIsAddingLibrary(false); setLibraryNameError(null); }}
                  newLibraryName={newLibraryName}
                  onNewLibraryNameChange={(value) => { setNewLibraryName(value); setLibraryNameError(null); }}
                  newLibraryNameError={libraryNameError}
                  onCreateLibrary={handleCreateLibrary}
                  onDeleteLibrary={handleDeleteLibrary}
                  onOpenAddBook={addFlow.openNewBookModal}
                />

                {activeView !== 'dashboard' && <ReadingStats stats={readingStats} />}

                <button
                  className="ai-chat-fab"
                  onClick={() => setIsAiChatOpen(true)}
                  title={t('aiChat.fabTitle')}
                  aria-label={t('aiChat.fabTitle')}
                >
                  <SparkleIcon />
                </button>

                {isAiChatOpen && (
                  <Suspense fallback={null}>
                    <AiChatDrawer userId={user.id} isDemo={isDemo} onClose={() => setIsAiChatOpen(false)} />
                  </Suspense>
                )}

                {activeView === 'cards' && (
                  <CardsView
                    books={currentLibraryBooks}
                    onOpenBook={addFlow.openBookDetailModal}
                    onDeleteBook={handleDeleteBook}
                    renderStars={renderStars}
                  />
                )}

                {activeView === 'table' && (
                  <TableView
                    books={bookFilters.filteredBooks}
                    categories={bookFilters.categories}
                    uniqueAuthors={bookFilters.uniqueAuthors}
                    uniqueTags={bookFilters.uniqueTags}
                    searchQuery={bookFilters.searchQuery}
                    onSearchQueryChange={bookFilters.setSearchQuery}
                    selectedCategory={bookFilters.selectedCategory}
                    onSelectedCategoryChange={bookFilters.setSelectedCategory}
                    selectedAuthor={bookFilters.selectedAuthor}
                    onSelectedAuthorChange={bookFilters.setSelectedAuthor}
                    selectedTag={bookFilters.selectedTag}
                    onSelectedTagChange={bookFilters.setSelectedTag}
                    filterStatus={bookFilters.filterStatus}
                    onFilterStatusChange={bookFilters.setFilterStatus}
                    onOpenBook={addFlow.openBookDetailModal}
                    onDeleteBook={handleDeleteBook}
                    renderStars={renderStars}
                  />
                )}

                {activeView === 'shelf' && (
                  <ShelfView
                    books={currentLibraryBooks}
                    shelfCount={shelfCount}
                    shelfDnd={shelfDnd}
                    onOpenBook={addFlow.openBookDetailModal}
                  />
                )}

                {activeView === 'dashboard' && (
                  <Suspense fallback={<p className="app-loading-text">{t('app.loading')}</p>}>
                    <DashboardPage libraryId={activeLibraryId} books={currentLibraryBooks} />
                  </Suspense>
                )}

                {addFlow.isAddChoiceOpen && (
                  <AddChoiceModal
                    onClose={addFlow.closeAddChoice}
                    onBarcodeAdd={addFlow.startBarcodeAdd}
                    onSearchAdd={addFlow.startSearchAdd}
                    onBatchAdd={addFlow.startBatchScanAdd}
                    onManualAdd={addFlow.startManualAdd}
                  />
                )}

                {addFlow.isScannerOpen && (
                  <div className="modal-overlay" onClick={addFlow.closeScanner}>
                    <div onClick={(e) => e.stopPropagation()} className="modal-inline-panel modal-inline-panel--wide">
                      <Suspense fallback={null}>
                        <BarcodeScanner onScan={addFlow.handleBarcodeScanned} onClose={addFlow.closeScanner} />
                      </Suspense>
                    </div>
                  </div>
                )}

                {addFlow.isSearchOpen && (
                  <div className="modal-overlay" onClick={addFlow.closeSearch}>
                    <div onClick={(e) => e.stopPropagation()} className="modal-inline-panel">
                      <BookSearch onSelect={addFlow.handleSearchResultSelect} onClose={addFlow.closeSearch} />
                    </div>
                  </div>
                )}

                {addFlow.isBatchScanOpen && (
                  <div className="modal-overlay" onClick={(e) => e.stopPropagation()}>
                    <div className="modal-inline-panel modal-inline-panel--wide">
                      <Suspense fallback={null}>
                        <BatchScanner
                          books={books}
                          activeLibraryId={activeLibraryId}
                          addBook={addOrQueueBook}
                          isOnline={isOnline}
                          onBatchSaved={library.refreshStats}
                          onClose={addFlow.closeBatchScan}
                          onManualAddIsbn={addFlow.handleManualAddFromIsbn}
                        />
                      </Suspense>
                    </div>
                  </div>
                )}

                {addFlow.isLookingUpIsbn && (
                  <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '320px', padding: '30px', textAlign: 'center' }}>
                      <p style={{ color: 'var(--text)', fontFamily: 'var(--font-body)', margin: 0 }}>{t('isbnLookup.loading')}</p>
                    </div>
                  </div>
                )}

                {addFlow.isModalOpen && (
                  <BookModal
                    onClose={addFlow.closeBookModal}
                    onSave={handleSaveBook}
                    selectedBook={addFlow.selectedBook}
                    prefillData={addFlow.prefillBook}
                    existingAuthors={bookFilters.uniqueAuthors}
                    existingTags={bookFilters.uniqueTags}
                    libraries={libraries}
                    librariesLoading={librariesLoading}
                    onCreateLibrary={handleCreateLibraryFromBookModal}
                    activeLibraryId={activeLibraryId}
                  />
                )}
              </>
            )}
          </div>
        )}
      </AuthGate>
    </>
  );
}

export default App;
