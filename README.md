<p align="center">
  <img src="public/favicon.svg" width="72" alt="BookShelf logo">
</p>

<h1 align="center">BookShelf</h1>

<p align="center">
  <strong>Your bookshelf, wherever you go.</strong>
</p>

<p align="center">
  <a href="#english">
    <img src="https://img.shields.io/badge/English-1a1a1a?style=for-the-badge" alt="English">
  </a>
  &nbsp;
  <a href="#türkçe">
    <img src="https://img.shields.io/badge/Türkçe-1a1a1a?style=for-the-badge" alt="Türkçe">
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React_19-1a1a1a?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/Vite-1a1a1a?style=for-the-badge&logo=vite&logoColor=B73BFE" alt="Vite">
  <img src="https://img.shields.io/badge/Supabase-1a1a1a?style=for-the-badge&logo=supabase&logoColor=3ECF8E" alt="Supabase">
  <img src="https://img.shields.io/badge/Gemini_API-1a1a1a?style=for-the-badge&logo=googlegemini&logoColor=8E75FF" alt="Gemini API">
  <a href="https://github.com/kagankurubas/bookshelf/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/kagankurubas/bookshelf/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI status">
  </a>
  <img src="https://img.shields.io/badge/tests-610_passing-3ECF8E?style=for-the-badge" alt="610 tests passing">
</p>

<p align="center">
  <a href="https://yourbookshelf-app.netlify.app">
    <img src="https://img.shields.io/badge/Live_Demo-yourbookshelf--app.netlify.app-55b98a?style=for-the-badge&logo=netlify&logoColor=white" alt="Live demo on Netlify">
  </a>
</p>

---

## English

A personal book-tracking app — log your books, filter by category,
status and rating, add them fast by scanning a barcode or searching by
title, and arrange them on a real-feeling bookshelf you can drag and
drop. Includes a Book Assistant that recommends books based on your
library and lets you chat about what you're reading.

### Demo

<p align="center">
  <img src="docs/screenshots/demo.gif" alt="BookShelf demo: browsing views, the dynamic shelf, and the AI Book Assistant" width="720">
</p>

### Features

- **Book management** — title, author, publisher, category, reading
  status, rating, page count, cover image, notes.
- **Three views** — cards, a filterable/searchable table, and a
  bookshelf.
- **Dynamic shelves** — no fixed slot/capacity; each shelf row grows to
  exactly however many books you put on it, and you can drag books
  between shelves and reorder them (on touch devices, tap a book's
  handle to pick it up, then tap where it should go).
- **Multiple libraries** — organize books into separate libraries; the
  first one you create becomes a protected main library that always
  holds every book, so nothing gets orphaned if you delete another one.
- **Reading statistics dashboard** — total books/pages read and average
  rating, yearly and monthly reading trends, and a category breakdown,
  all filterable by year.
- **Fast add flows** — scan a barcode (single or batch), search by
  title (Open Library), or add manually.
- **Book Assistant** — an AI chat panel that gives personalized
  recommendations based on your library and remembers conversation
  history (Gemini API).
- **Multi-language** — Turkish / English.
- **Accounts** — email/password sign-in; every user's data (libraries,
  books, chats) is isolated via Supabase Row Level Security.
- **Account deletion** — permanently delete your account and every bit
  of your data (libraries, books, Book Assistant chat history) from
  Settings, behind a confirmation step (type to confirm, or re-enter
  your password).
- **Data export/import** — download all your books as CSV or JSON from
  Settings, or import your library from a Goodreads or StoryGraph CSV
  export, with a preview step that flags likely duplicates before
  anything is added.

### Screenshots

<table align="center">
  <tr>
    <td align="center">
      <img src="docs/screenshots/cards-view.jpg" alt="Cards view" width="300">
      <br><strong>Cards</strong>
    </td>
    <td align="center">
      <img src="docs/screenshots/table-view.jpg" alt="Table view" width="300">
      <br><strong>Table</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/shelf-view.jpg" alt="Dynamic bookshelf view" width="300">
      <br><strong>Dynamic shelf</strong>
    </td>
    <td align="center">
      <img src="docs/screenshots/ai-chat.jpg" alt="AI Book Assistant chat panel" width="300">
      <br><strong>Book Assistant</strong>
    </td>
  </tr>
</table>

### Tech stack

- **Frontend**: React 19 + Vite, `react-i18next` (TR/EN)
- **Backend**: Supabase (Postgres + Auth + Row Level Security + Edge
  Functions)
- **AI**: Google Gemini API, called from a server-side Edge Function
  (the key never reaches the browser)
- **Barcode scanning**: `zxing-wasm`
- **Book search/ISBN lookup**: Open Library API
- **Testing**: Vitest + React Testing Library
- **CI**: GitHub Actions (lint, test, build, static security checks and
  RLS/ai-chat integration tests on every push and PR to `main`)

Designed to run entirely on free tiers (Supabase free tier + Gemini
API free tier).

### Setup

**1. Install dependencies**

```bash
npm install
```

**2. Supabase project**

Create a free project at [supabase.com](https://supabase.com).

- **Fresh/empty project**: run the whole `supabase/schema.sql` file in
  the SQL Editor — sets up every table, RLS policy and constraint in
  one go.
- **Upgrading an existing project**: run the files in
  `supabase/migrations/` in numeric order. The `003_auth_step1` →
  `004_auth_step2` → `005_auth_step3` trio must run in sequence
  specifically (add column → backfill existing rows to the first
  account → lock down RLS) — see the comments in each file.

> **Important:** Under Supabase Dashboard → **Authentication → URL
> Configuration**, the **Site URL** and **Redirect URLs** fields must
> match where the app actually runs (your production Netlify domain,
> plus `http://localhost:5173/**` for local dev). This can't be done
> from code — it's a manual dashboard step — otherwise the link in the
> "verify your email" message can send users to the wrong address
> (and a 404) after sign-up.

**3. Environment variables**

Copy `.env.example` to `.env` and fill in your Supabase project URL
and `anon`/`publishable` key (Project Settings → API):

```bash
cp .env.example .env
```

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

These two values end up in the browser bundle, and that's **expected**
— security relies entirely on Row Level Security, not on keeping this
key secret.

**4. Book Assistant (optional)**

The app works fully without the AI chat feature. To enable it:

1. Get a free Gemini API key from
   [Google AI Studio](https://aistudio.google.com/apikey).
2. Supabase Dashboard → **Edge Functions** → create a new function
   named `ai-chat`, paste the contents of
   `supabase/functions/ai-chat/index.ts`, deploy.
3. In the same section, add a **Secret** named `GEMINI_API_KEY` with
   the key from step 1.

This key must **never** go into `.env` — unlike the Supabase anon key,
it grants unrestricted access on its own and must stay server-side.

**5. Account deletion**

The "Delete My Account" option in Settings needs its own Edge
Function, since removing a user requires the service-role key:

- Supabase Dashboard → **Edge Functions** → create a new function
  named `delete-account`, paste the contents of
  `supabase/functions/delete-account/index.ts`, deploy.

No secret to add here — unlike the Gemini key, the service-role key
doesn't go through `.env` or a manual Secret at all: Supabase injects
`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`
into every Edge Function automatically. (The Dashboard actually
refuses to let you create a secret with the `SUPABASE_` prefix
yourself — that's expected, not an error to work around.)

**6. Run**

```bash
npm run dev
```

Use **Sign Up** on the screen that opens to create your first account.

### Commands

| Command             | What it does                    |
| -------------------- | -------------------------------- |
| `npm run dev`         | Start the dev server            |
| `npm run build`       | Production build (`dist/`)      |
| `npm run lint`        | Run ESLint                      |
| `npm run test`        | Run the test suite once         |
| `npm run test:watch`  | Run tests in watch mode         |
| `npm run preview`     | Preview the production build    |
| `npm run seed:demo`   | Create/refresh the public demo account (see [docs/demo-mode.md](docs/demo-mode.md)) |

### Tests

![610 tests passing](https://img.shields.io/badge/tests-610_passing-3ECF8E?style=flat-square)
![CI](https://img.shields.io/github/actions/workflow/status/kagankurubas/bookshelf/ci.yml?branch=main&style=flat-square&label=CI)

A real Vitest + React Testing Library suite covering the app's core
logic: the auth, books and libraries hooks and the AI chat hook (with
Supabase mocked), shelf drag-and-drop reordering including the
tap-to-pick-and-place fallback used on touch devices, the deterministic
shelf-spine sizing math, the dashboard's colorblind-safe category
color mapping, the Open Library API wrapper (response mapping and
caching, with `fetch` mocked), the CSV/JSON export builders and the
Goodreads/StoryGraph CSV import parsers (column mapping, status
mapping, duplicate detection, malformed-row handling), UI components such as the book, settings, import preview and AI chat
modals (rendering, click handlers, translated labels), and the
security-walls static checks under `scripts/security-walls/`. Modest
but real coverage, not exhaustive.

Every push and PR to `main` also runs lint + test + build + the
security-walls checks (`npm run check:security`), plus the RLS/ai-chat
integration suite against a local Supabase, in
[GitHub Actions](https://github.com/kagankurubas/bookshelf/actions).

```bash
npm run test
```

### RLS integration tests

A separate, opt-in suite under `tests/integration/rls/` runs against a real
**local** Supabase instance (Postgres + Auth + PostgREST via the Supabase
CLI) instead of mocks, to actually prove that Row Level Security isolates
one user's books/libraries/notes/AI chats from another's.

Prerequisites:

- Docker must be running (the Supabase CLI's `supabase start` needs it).
- Run `npx supabase start` once (first time per session; downloads images on
  first run). It prints `API_URL`, `ANON_KEY`, and `SERVICE_ROLE_KEY`.
- Create `.env.test.local` in the repo root (never committed -
  `.gitignore`'s `*.local` pattern covers it, and it must never hold a real
  project's service-role key) using **exactly the values `supabase start`
  just printed** - the local demo JWT has changed between CLI versions, so
  don't copy a fixed value from here or from an old note:

  ```
  SUPABASE_URL=<API_URL from supabase start>
  SUPABASE_ANON_KEY=<ANON_KEY from supabase start>
  SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY from supabase start>
  ```
- In a second terminal, serve the Edge Functions for the `ai-chat` tests
  under `tests/integration/ai-chat/`, which point it at a fake Gemini the
  tests start on port 54399 (the env file holds no real key):

  ```bash
  npx supabase functions serve --env-file tests/integration/ai-chat/functions.env
  ```

```bash
npm run test:integration
```

The suite has its own `vitest.integration.config.js` (Node environment) and
refuses to run - failing fast, before any test - if `SUPABASE_URL` doesn't
point at `localhost`/`127.0.0.1`, so it can never touch a real project. It
is completely separate from `npm run test` above.

### Project structure

```
src/
  components/   UI components (each in its own folder with .jsx + .css)
  hooks/        Data hooks talking to Supabase (useBooks, useAuth, ...)
  lib/          Supabase client, Open Library wrapper, small pure utils
  i18n/         Translation files (tr.json, en.json)
  test/         Vitest setup (jsdom + i18n + RTL cleanup)
supabase/
  schema.sql          Target schema for a brand-new project
  migrations/         Ordered SQL files for upgrading an existing project
  functions/ai-chat/  Gemini proxy (pasted manually into the Supabase Dashboard)
scripts/
  security-walls/    Static security checks (npm run check:security)
tests/
  integration/rls/   RLS integration tests against local Supabase (see above)
  integration/ai-chat/  ai-chat end-to-end tests against a fake Gemini (see above)
```

### Roadmap

- A year-end reading recap view (top category, highest-rated book,
  total pages, etc.)
- A community/friends system so users can connect with each other
- Tracking books lent between friends

---

## Türkçe

Kişisel kitap takip uygulaması — kitaplarını kaydet, kategori/durum/puan
bazlı filtrele, barkod okutarak veya arayarak hızlıca ekle, ve kitaplarını
gerçek bir kitaplık rafı gibi sürükle-bırakla düzenle. Kitaplığına göre
öneri sunan ve kitaplar hakkında sohbet edebileceğin bir Kitap Asistanı da
dahil.

### Demo

<p align="center">
  <img src="docs/screenshots/demo.gif" alt="BookShelf demo: görünümler arası geçiş, dinamik raf ve AI Kitap Asistanı" width="720">
</p>

### Özellikler

- **Kitap yönetimi** — başlık, yazar, yayınevi, kategori, okuma durumu,
  puan, sayfa sayısı, kapak görseli, notlar.
- **Üç görünüm** — kart, tablo (filtrelenebilir/aranabilir) ve kitaplık
  rafı.
- **Dinamik raf sistemi** — sabit slot/kapasite yok, her raf üzerine
  koyduğun kitap sayısı kadar uzuyor; kitapları sürükleyerek raflar
  arasında taşıyabilir, sırasını değiştirebilirsin (dokunmatik
  ekranlarda kitabın tutamacına dokunup seçtikten sonra hedefe
  dokunarak da taşıyabilirsin).
- **Birden fazla kitaplık** — kitaplarını ayrı kitaplıklara ayır; ilk
  oluşturduğun kitaplık, her kitabı her zaman barındıran korumalı bir
  ana kitaplık olur - başka bir kitaplığı silsen bile hiçbir kitap
  sahipsiz kalmaz.
- **Okuma istatistikleri panosu** — toplam okunan kitap/sayfa ve
  ortalama puan, yıllık ve aylık okuma trendleri, kategoriye göre
  dağılım - hepsi yıla göre filtrelenebilir.
- **Hızlı ekleme** — barkod tarayarak (tekli veya toplu), kitap adıyla
  arayarak (Open Library) ya da elle.
- **Kitap Asistanı** — kitaplığına göre kişiselleştirilmiş öneriler
  sunan, kitaplar hakkında sohbet edebileceğin, geçmişi saklanan bir AI
  sohbet paneli (Gemini API).
- **Çoklu dil** — Türkçe / İngilizce.
- **Hesaplar** — e-posta/şifre ile giriş, her kullanıcının verisi
  (kitaplıklar, kitaplar, sohbetler) yalnızca kendisine ait ve izole
  (Supabase Row Level Security).
- **Hesap silme** — Ayarlar'dan hesabını ve tüm verini (kitaplıklar,
  kitaplar, Kitap Asistanı sohbet geçmişi) bir onay adımının ardından
  (onay metni yaz ya da şifreni tekrar gir) kalıcı olarak silebilirsin.
- **Veri dışa/içe aktarma** — Ayarlar'dan tüm kitaplarını CSV veya JSON
  olarak indirebilir, ya da Goodreads/StoryGraph'tan aldığın bir CSV
  dosyasıyla kitaplığını içe aktarabilirsin - hiçbir şey eklenmeden önce
  olası çift kayıtları işaretleyen bir önizleme ekranıyla.

### Ekran görüntüleri

<table align="center">
  <tr>
    <td align="center">
      <img src="docs/screenshots/cards-view.jpg" alt="Kart görünümü" width="300">
      <br><strong>Kartlar</strong>
    </td>
    <td align="center">
      <img src="docs/screenshots/table-view.jpg" alt="Tablo görünümü" width="300">
      <br><strong>Tablo</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/shelf-view.jpg" alt="Dinamik kitaplık rafı görünümü" width="300">
      <br><strong>Dinamik raf</strong>
    </td>
    <td align="center">
      <img src="docs/screenshots/ai-chat.jpg" alt="AI Kitap Asistanı sohbet paneli" width="300">
      <br><strong>Kitap Asistanı</strong>
    </td>
  </tr>
</table>

### Teknoloji

- **Frontend**: React 19 + Vite, `react-i18next` (TR/EN)
- **Backend**: Supabase (Postgres + Auth + Row Level Security + Edge
  Functions)
- **AI**: Google Gemini API (sunucu tarafında bir Edge Function
  üzerinden çağrılıyor — anahtar hiçbir zaman tarayıcıya inmiyor)
- **Barkod tarama**: `zxing-wasm`
- **Kitap arama/ISBN**: Open Library API
- **Test**: Vitest + React Testing Library
- **CI**: GitHub Actions (`main`'e her push ve PR'da lint, test, build,
  statik güvenlik kontrolleri ve RLS/ai-chat entegrasyon testleri)

Proje tamamen ücretsiz katmanlarla çalışacak şekilde tasarlandı
(Supabase free tier + Gemini API free tier).

### Kurulum

**1. Bağımlılıklar**

```bash
npm install
```

**2. Supabase projesi**

[supabase.com](https://supabase.com) üzerinde ücretsiz bir proje oluştur.

- **Yeni/boş bir proje için:** SQL Editor'da `supabase/schema.sql`
  dosyasının tamamını çalıştır — tüm tabloları, RLS politikalarını ve
  kısıtlamaları tek seferde kurar.
- **Var olan bir projeyi güncellemek için:** `supabase/migrations/`
  klasöründeki dosyaları numara sırasına göre çalıştır. `003_auth_step1`
  → `004_auth_step2` → `005_auth_step3` üçlüsü özellikle sırayla
  ilerlemeli (önce kolon eklenir, sonra mevcut veri ilk hesaba bağlanır,
  en son RLS kilitlenir) — ayrıntılar dosyaların içindeki yorumlarda.

> **Önemli:** Supabase Dashboard → **Authentication → URL Configuration**
> altında **Site URL** ve **Redirect URLs** alanlarının uygulamanın
> gerçekte çalıştığı adreslerle eşleşmesi gerekir (ör. production
> Netlify domain'in ve yerel geliştirme için `http://localhost:5173/**`).
> Bu adım koddan yapılamaz, dashboard'dan elle ayarlanmalı — aksi halde
> kayıt sonrası gelen doğrulama e-postasındaki link kullanıcıyı yanlış
> bir adrese (dolayısıyla 404'e) yönlendirebilir.

**3. Ortam değişkenleri**

`.env.example` dosyasını `.env` olarak kopyala ve Supabase proje
ayarlarından (Project Settings → API) URL ve `anon`/`publishable`
anahtarını doldur:

```bash
cp .env.example .env
```

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

Bu iki değer tarayıcıya gömülür ve bu **normaldir** — güvenlik tamamen
Row Level Security politikalarına dayanır, anahtarın kendisi tek başına
hiçbir yetki vermez.

**4. Kitap Asistanı (opsiyonel)**

AI sohbet özelliği olmadan da uygulama tam çalışır. İstersen:

1. [Google AI Studio](https://aistudio.google.com/apikey)'dan ücretsiz
   bir Gemini API anahtarı al.
2. Supabase Dashboard → **Edge Functions** → yeni fonksiyon oluştur,
   adını `ai-chat` yap, içeriğini `supabase/functions/ai-chat/index.ts`
   dosyasından yapıştır, deploy et.
3. Aynı yerde **Secrets** kısmına `GEMINI_API_KEY` adında bir secret
   ekle (değeri adım 1'deki anahtar).

Bu anahtar **asla** `.env`'e eklenmemeli — Gemini anahtarı, Supabase'in
anon key'inin aksine tek başına tam yetki verir ve sadece Edge
Function'ın sunucu tarafında saklanmalı.

**5. Hesap silme**

Ayarlar'daki "Hesabımı Sil" seçeneği kendi Edge Function'ına ihtiyaç
duyar, çünkü bir kullanıcıyı silmek service-role anahtarı gerektirir:

- Supabase Dashboard → **Edge Functions** → yeni fonksiyon oluştur,
  adını `delete-account` yap, içeriğini
  `supabase/functions/delete-account/index.ts` dosyasından yapıştır,
  deploy et.

Burada eklenecek bir secret yok — Gemini anahtarının aksine
service-role anahtarı `.env`'den ya da manuel bir Secret'tan hiç
geçmiyor: Supabase her Edge Function'a `SUPABASE_URL`,
`SUPABASE_ANON_KEY` ve `SUPABASE_SERVICE_ROLE_KEY`'i otomatik olarak
enjekte ediyor. (Dashboard, `SUPABASE_` ön ekiyle başlayan bir secret'ı
kendin oluşturmana zaten izin vermiyor — bu beklenen bir davranış,
aşılması gereken bir hata değil.)

**6. Çalıştır**

```bash
npm run dev
```

Açılan sayfadan **Kayıt Ol** ile ilk hesabını oluştur.

### Komutlar

| Komut                | Açıklama                          |
| ---------------------- | ---------------------------------- |
| `npm run dev`           | Geliştirme sunucusu               |
| `npm run build`         | Production build (`dist/`)        |
| `npm run lint`          | ESLint kontrolü                   |
| `npm run test`          | Test paketini bir kez çalıştır    |
| `npm run test:watch`    | Testleri izleme modunda çalıştır  |
| `npm run preview`       | Build çıktısını lokal önizleme    |
| `npm run seed:demo`     | Herkese açık demo hesabını oluştur/yenile (bkz. [docs/demo-mode.md](docs/demo-mode.md)) |

### Testler

![610 test geçiyor](https://img.shields.io/badge/testler-610_ge%C3%A7iyor-3ECF8E?style=flat-square)
![CI](https://img.shields.io/github/actions/workflow/status/kagankurubas/bookshelf/ci.yml?branch=main&style=flat-square&label=CI)

Uygulamanın temel mantığını kapsayan gerçek bir Vitest + React Testing
Library paketi var: auth, kitaplar ve kitaplıklar hook'ları ile AI sohbet
hook'u (Supabase mock'lanarak), raf üzerinde sürükle-bırak ile yeniden
sıralama - dokunmatik ekranlarda kullanılan dokunarak-seç-ve-taşı
alternatifi dahil - deterministik kitap sırtı boyutlandırma matematiği,
dashboard'daki renk-körlüğü güvenli kategori renk eşlemesi, Open Library
API sarmalayıcısı (yanıt eşleme ve önbellekleme, `fetch` mock'lanarak),
CSV/JSON export üreticileri ve Goodreads/StoryGraph CSV import
parser'ları (sütun eşleme, durum eşleme, çift kayıt tespiti, bozuk
satır ele alımı), kitap, ayarlar, import önizleme ve AI sohbet modalları gibi UI
bileşenleri (render, tıklama davranışı, çevrilen etiketler) ve
`scripts/security-walls/` altındaki statik güvenlik kontrolleri.
Mütevazı ama gerçek bir coverage, kapsamlı değil.

`main`'e her push ve PR'da ayrıca
[GitHub Actions](https://github.com/kagankurubas/bookshelf/actions)
lint + test + build'i, security-walls kontrollerini
(`npm run check:security`) ve local Supabase'e karşı RLS/ai-chat
entegrasyon paketini otomatik çalıştırıyor.

```bash
npm run test
```

### RLS entegrasyon testleri

`tests/integration/rls/` altında, mock yerine gerçek bir **local** Supabase
örneğine (Supabase CLI ile ayağa kaldırılan Postgres + Auth + PostgREST)
karşı çalışan, ayrı ve isteğe bağlı bir test paketi var. Amacı, Row Level
Security'nin bir kullanıcının kitap/kitaplık/not/AI sohbetini gerçekten bir
başka kullanıcıdan izole ettiğini kanıtlamak.

Önkoşullar:

- Docker çalışıyor olmalı (Supabase CLI'ın `supabase start` komutu için).
- `npx supabase start`'ı bir kez çalıştır (oturum başına bir kez yeterli;
  ilk seferinde imajları indirir). Çıktısında `API_URL`, `ANON_KEY` ve
  `SERVICE_ROLE_KEY` yazar.
- Repo kökünde `.env.test.local` dosyasını oluştur (asla commit'lenmez -
  `.gitignore`'daki `*.local` deseni kapsıyor - ve gerçek bir projenin
  service-role key'ini hiçbir zaman tutmamalı), `supabase start`'ın **az
  önce yazdırdığı değerleri birebir kullanarak** - local demo JWT'si CLI
  sürümleri arasında değişebiliyor, buradan veya eski bir nottan sabit bir
  değer kopyalama:

  ```
  SUPABASE_URL=<supabase start çıktısındaki API_URL>
  SUPABASE_ANON_KEY=<supabase start çıktısındaki ANON_KEY>
  SUPABASE_SERVICE_ROLE_KEY=<supabase start çıktısındaki SERVICE_ROLE_KEY>
  ```
- İkinci bir terminalde, `tests/integration/ai-chat/` altındaki `ai-chat`
  testleri için Edge Function'ları servis et. Bu, fonksiyonu testlerin 54399
  portunda açtığı sahte Gemini'ye yönlendirir (env dosyasında gerçek anahtar
  yok):

  ```bash
  npx supabase functions serve --env-file tests/integration/ai-chat/functions.env
  ```

```bash
npm run test:integration
```

Paket kendi `vitest.integration.config.js`'ine (Node ortamı) sahiptir ve
`SUPABASE_URL` `localhost`/`127.0.0.1` dışında bir yeri gösteriyorsa hiçbir
test çalışmadan önce açık bir hatayla durur - böylece gerçek bir projeye
karşı asla çalışamaz. Yukarıdaki `npm run test`'ten tamamen bağımsızdır.

### Klasör yapısı

```
src/
  components/   UI bileşenleri (her biri kendi klasöründe .jsx + .css)
  hooks/        Supabase ile konuşan veri hook'ları (useBooks, useAuth, ...)
  lib/          Supabase client, Open Library API sarmalayıcısı, küçük saf yardımcılar
  i18n/         Dil dosyaları (tr.json, en.json)
  test/         Vitest kurulumu (jsdom + i18n + RTL temizliği)
supabase/
  schema.sql        Yeni bir proje için sıfırdan hedef şema
  migrations/       Var olan bir projeyi güncellemek için sıralı SQL dosyaları
  functions/ai-chat/  Gemini proxy'si (Supabase Dashboard'a manuel yapıştırılır)
scripts/
  security-walls/   Statik güvenlik kontrolleri (npm run check:security)
tests/
  integration/rls/  Local Supabase'e karşı RLS entegrasyon testleri (yukarı bkz.)
  integration/ai-chat/  Sahte Gemini'ye karşı ai-chat uçtan uca testleri (yukarı bkz.)
```

### Yol haritası

- Yıl sonu okuma özeti görünümü (en çok okunan kategori, en yüksek
  puanlı kitap, toplam sayfa vb.)
- Kullanıcıların birbiriyle tanışabileceği, kitap önerebileceği bir
  topluluk/arkadaşlık sistemi
- Kitapları arkadaşlar arasında ödünç verme takibi
