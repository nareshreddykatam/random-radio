# 📻 Random Radio — Infinite Continuous Online Music Player & Real-Time Listening Rooms

A modern, production-grade web application that operates both as a personal online radio station and a **collaborative real-time listening room** platform where friends can stream and queue music together in near real-time.

---

## 🌟 Key Features

### 🎧 1. Solo Radio Station (Random Radio)
* **Indian Music Library**: Curated catalog of Tamil, Telugu, Hindi & Malayalam cinema tracks with full metadata (movie, music directors, singers, heroes/heroines, lyricists, language, year, genre).
* **Continuous Automated Playback**: Indefinitely plays music using the real HTML5 Audio API via the `ended` event.
* **Fisher-Yates Shuffled Queue**: Cycle-exhausted shuffling with cycle boundary duplicate prevention ($E \to E$ prevention).
* **Fresh Empty Library**: Ships with a zero-song catalog. Add your own music through the automatic upload flow, or enable the optional demo songs for local previews.
* **Resilient Error Recovery**: Auto-skips broken tracks within 800ms with a non-blocking toast.
* **Interactive Player UI**: Ambient glowing backdrop, vinyl record cover animations, interactive scrubber with buffer and hover timestamp preview, and responsive volume controls.
* **Dynamic Browse Categories**: Filter by language, music director, artist, hero, heroine, singer, lyricist, movie, year, or genre — all derived live from your catalog.
* **Fully Automatic Song Upload**: Pick a file → tags + filename + **MusicBrainz + iTunes + TMDB** are queried server-side, artwork is fetched from Cover Art Archive / iTunes / TMDB automatically, and every field is confidence-scored and confirmed before saving (duplicate detection by file hash & title). Unidentifiable songs show *"Could not confidently identify this song."* instead of fake data.
* **My Library Manager**: Edit metadata, replace audio/artwork, or delete songs (also removes files from Supabase Storage).
* **Search & Favorites**: Instant multi-field search across all metadata, persistent favorites, and timestamped history.

### 👥 2. Real-Time Shared Listening Rooms
* **Instant Room Creation**: Generate short, shareable 6-digit room codes (e.g. `7XK92P`).
* **Server-Authoritative Synchronization**: Clients calculate `currentPosition = isPlaying ? ((now - startedAt) / 1000) + position : position` rather than constantly polling timestamps.
* **Sub-Second Drift Correction**: Differences $<250$ms are ignored to prevent audio stutter; differences $>500$ms smoothly correct the playback position.
* **Collaborative Shared Queue**: Anyone in the room can search songs and click **"+ Add to Queue"**. Changes appear in real-time across all listeners.
* **Authoritative Track Transitions**: When a song ends, the host (or atomic transaction) transitions to the next queued track or falls back to a random catalog track so the party never stops.
* **Live Participant Presence & Host Migration**: Shows online listener status with host crowns. If the host leaves, the oldest active listener is automatically elected as the new host.
* **Real-Time Room Chat**: In-room chat messages with timestamps and automatic announcements (e.g. *"🎵 Rahul added Starboy"* and *"▶ Now playing: Starboy"*).
* **Shareable Room URLs**: Direct route `/room/[roomCode]` allows instant joining with Web Share API and one-click link copying.
* **Host Permission Settings**: Host can toggle whether all participants can control playback or add tracks.

---

## 📂 Project Architecture

```text
├── app/
│   ├── globals.css                # Tailwind base, dark mode, custom range sliders & glows
│   ├── layout.tsx                 # Root layout, PWA meta tags, SEO viewport
│   ├── page.tsx                   # Main entry point (Solo Radio)
│   ├── api/
│   │   └── metadata/resolve/      # Server-side automatic metadata resolution endpoint
│   └── room/
│       └── [roomCode]/
│           └── page.tsx           # Direct route for shareable listening rooms
├── components/
│   ├── navigation/
│   │   ├── Header.tsx             # Brand, live on-air indicator, Home/Browse/Library/Upload triggers
│   │   ├── FilterBar.tsx          # Dynamic language pills + active filter chips
│   │   └── BrowseDrawer.tsx       # Multidimensional browse by language, artist, movie, etc.
│   ├── home/
│   │   └── HomeView.tsx           # Discovery panel: recent, languages, directors, heroes, singers, movies
│   ├── player/
│   │   ├── AlbumArt.tsx           # Dynamic vinyl glow & cover artwork
│   │   ├── AudioVisualizer.tsx    # Responsive animated rhythm wave bars
│   │   ├── PlayerControls.tsx     # Hero play/pause, skip, shuffle, repeat, favorite
│   │   ├── ProgressBar.tsx        # Interactive scrubber with buffer bar and hover tooltip
│   │   ├── RandomRadioApp.tsx     # Master orchestrator (Solo vs Room view toggle)
│   │   ├── TrackInfo.tsx          # Track title, movie, singers, badges (clickable filters)
│   │   └── VolumeControl.tsx      # Volume slider and smart mute toggle
│   ├── rooms/
│   │   ├── CreateRoomModal.tsx    # Room creation dialog
│   │   ├── JoinRoomModal.tsx      # Room code entry dialog
│   │   ├── ParticipantList.tsx    # Online presence & host badges
│   │   ├── RoomChat.tsx           # Live chat & song announcements
│   │   ├── RoomHeader.tsx         # Room title, share link, code pill, and exit button
│   │   ├── RoomQueue.tsx          # Collaborative shared queue
│   │   ├── RoomSearchDrawer.tsx   # Search & add to room queue drawer
│   │   ├── RoomSettingsModal.tsx  # Host control permissions modal
│   │   └── RoomView.tsx           # Full-screen collaborative listening room UI
│   ├── queue/
│   │   ├── QueueDrawer.tsx        # Solo mode slide-over queue drawer
│   │   └── QueueItem.tsx          # Queue row component
│   ├── search/
│   │   └── SearchModal.tsx        # Solo mode search modal
│   ├── library/
│   │   ├── EditSongModal.tsx      # Edit metadata / replace audio & artwork
│   │   ├── FavoritesModal.tsx     # Saved favorites dialog
│   │   ├── HistoryModal.tsx       # Recently played tracks history
│   │   └── MyLibraryModal.tsx     # Full catalog manager (search, edit, delete)
│   └── modals/
│       ├── ShortcutsModal.tsx     # Keyboard shortcuts cheat-sheet
│       ├── SongMetadataFields.tsx # Reusable editable metadata form
│       ├── SongUploadModal.tsx    # Smart upload with auto-detection & dedupe
│       └── StartRadioOverlay.tsx  # Initial autoplay unlock splash (dynamic categories)
├── data/
│   └── mockSongs.ts               # Curated Indian catalog, dev samples, language accents
├── hooks/
│   ├── useFavorites.ts            # Reactive localStorage favorites
│   ├── useKeyboardShortcuts.ts    # Global keyboard listener
│   ├── useMediaSession.ts         # Browser Media Session API bindings
│   ├── useRecentlyPlayed.ts       # History stack capped at 50 tracks
│   ├── useRoom.ts                 # Room state subscription, presence, queue, and chat
│   ├── useRoomPlayback.ts         # Authoritative room playback synchronizer & drift corrector
│   └── useShuffleQueue.ts         # Fisher-Yates randomization & cycle boundary engine
├── lib/
│   ├── auth.ts                    # Lazy anonymous sign-in for Firebase writes
│   ├── catalogUtils.ts            # Dynamic category getters, search, filters, display helpers
│   ├── dataProvider.ts            # Unified data provider (Firebase realtime + Mock + Custom)
│   ├── firebase.ts                # Firebase client init (Firestore + RTDB)
│   ├── firestore.ts               # Firestore CRUD + realtime subscription for 'songs'
│   ├── metadata/
│   │   ├── types.ts               # Shared resolver types (fields, confidence, artwork)
│   │   ├── languages.ts           # ISO-639-3 / ISO-639-1 → language names
│   │   ├── musicBrainzProvider.ts # MusicBrainz recording/release lookup
│   │   ├── coverArtProvider.ts    # Cover Art Archive front-500 artwork
│   │   ├── itunesProvider.ts      # iTunes Search cross-check + artwork
│   │   ├── movieMetadataProvider.ts # TMDB movie/cast (optional key)
│   │   └── metadataResolver.ts    # Provider chain, cross-check & confidence scoring
│   ├── metadata.ts                # ID3/filename/catalog metadata detection & hashing
│   ├── roomService.ts             # Realtime Database + BroadcastChannel room coordinator
│   ├── storage.ts                 # Supabase Storage uploader for audio & artwork
│   ├── supabase.ts                # Supabase client + anonymous auth for uploads
│   └── utils.ts                   # Formatting and Tailwind merge utilities
├── public/
│   └── manifest.json              # PWA manifest
├── scripts/
│   ├── resetCatalog.mjs           # Delete all Firestore songs + Supabase catalog files
│   ├── testMultiClientRoomJoin.mjs# Multi-client room join test
│   ├── testRoomSync.mjs           # Unit test suite for room sync & drift math
│   └── testShuffleEngine.mjs      # Algorithmic test suite for shuffle logic
├── types/
│   ├── music.ts                   # Music data models (Indian cinema metadata)
│   └── room.ts                    # Realtime room & playback state models
├── firestore.rules                # Firestore security rules (public read, authed write)
└── database.rules.json            # Realtime Database security rules (authed rooms)
```

---

## 🚀 Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Test Suites
```bash
node scripts/testShuffleEngine.mjs
node scripts/testRoomSync.mjs
```

### 3. Start Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🧪 Testing Real-Time Listening Rooms (Multi-Window)

1. Open `http://localhost:3000` in **Browser Window A**.
2. Click **Rooms** $\to$ **Create Room**. Enter your name (e.g. "Naresh") and click **Create & Join Room**.
3. Note the generated 6-digit room code (e.g. `7XK92P`). Click **"Tune In with Room"** to start audio playback.
4. Open `http://localhost:3000` in **Browser Window B** (or incognito).
5. Click **Rooms** $\to$ **Join Room** and enter code `7XK92P` and name (e.g. "Rahul").
6. **Verify Synchronization**:
   - Both windows play the exact same song in sync.
   - When User B searches and adds a song $\to$ it immediately appears in User A's queue.
   - When the track finishes, both clients transition to the next track automatically.
   - User A pauses or seeks $\to$ User B synchronizes immediately.
   - Messages sent in Chat appear in real-time on all clients.

---

## 🔥 Firebase + Supabase Configuration (Optional)

Random Radio runs out of the box with local mock songs and works without any Firebase/Supabase setup. With cloud services enabled you get:

* **Firebase Firestore**: a realtime, multi-device song catalog (streams updates live to every tab).
* **Supabase Storage**: durable MP3/WAV + artwork hosting for your uploads (`music/<songId>/audio.*` and `artwork/<songId>/cover.*`).
* **Firebase Realtime Database**: multi-device listening rooms (the app also includes a Next.js server store + BroadcastChannel for zero-config local rooms).

```text
                    RANDOM RADIO
                         │
             ┌───────────┼───────────┐
             ↓           ↓           ↓
         Firestore    RTDB       Supabase
             │           │           │
        Song metadata   Rooms       Storage
        Movies          Playback    MP3
        Directors       Queue       Artwork
        Heroes          Chat
        Languages       Presence
             │
             └───────────┬───────────┘
                         ↓
                   Random Radio
                         ↓
                  Listening Rooms
```

Create a `.env.local` file:
```env
# Firebase (catalog + realtime rooms)
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSy...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project
NEXT_PUBLIC_FIREBASE_DATABASE_URL=https://your-project-default-rtdb.firebaseio.com
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789
NEXT_PUBLIC_FIREBASE_APP_ID=1:123456789:web:abcdef

# Supabase (audio + artwork storage) — Dashboard → Project Settings → API
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_publishable_anon_key
```

> **Authentication**: the app signs in anonymously to both Firebase and Supabase before writes/uploads, so writes pass the auth-gated rules below. Enable **Anonymous Sign-In** in *Firebase Console → Authentication* and **Anonymous sign-ins** in *Supabase Dashboard → Authentication → Sign In / Up*.

### Cloud Firestore Security Rules (`firestore.rules`)

Song catalog is publicly readable (needed for playback in any browser); writes require an authenticated user.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /songs/{songId} {
      allow read: if true;
      allow write: if request.auth != null;
    }
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

### Supabase Storage (buckets + policies)

Create two public buckets — `music` and `artwork` — in *Supabase Dashboard → Storage*:

* **Public read**: any browser can stream/display the files (needed for continuous playback).
* **Authenticated write**: only signed-in users can upload/update/delete (no open INSERT/UPDATE/DELETE for everyone).

Storage policies to add per bucket (in the Supabase Storage policy editor):

```
-- Bucket: music / artwork
-- Anyone can read/stream published audio & artwork
create policy "public read" on storage.objects
  for select using (bucket_id in ('music', 'artwork'));

-- Only authenticated users can upload/update
create policy "authenticated insert" on storage.objects
  for insert to authenticated with check (bucket_id in ('music', 'artwork'));

-- Only authenticated users can update/delete
create policy "authenticated update" on storage.objects
  for update to authenticated using (bucket_id in ('music', 'artwork'));
create policy "authenticated delete" on storage.objects
  for delete to authenticated using (bucket_id in ('music', 'artwork'));
```

> Files are stored at `music/<songId>/audio.<ext>` and `artwork/<songId>/cover.<ext>` (public URLs written back to Firestore as `audioUrl` / `artworkUrl`).

### Firebase Realtime Database Security Rules

Listening rooms are only usable by signed-in users (the app signs in anonymously). Rules are kept in `database.rules.json`:

```json
{
  "rules": {
    "rooms": {
      ".read": "auth != null",
      ".write": "auth != null",
      "$roomId": {
        ".read": "auth != null",
        ".write": "auth != null"
      }
    }
  }
}
```

---

## 🛠 Troubleshooting: "Missing or insufficient permissions"

If uploads or catalog reads fail with `Missing or insufficient permissions` (Firestore) or `Permission denied` (RTDB), it means the **security rules have not been published** to your Firebase project — the repo rules files are not applied automatically.

1. **Publish Firestore rules** — Firebase Console → your project → **Firestore Database → Rules**, paste the contents of `firestore.rules`, then **Publish**.
2. **Publish RTDB rules** — Firebase Console → your project → **Realtime Database → Rules**, paste the contents of `database.rules.json`, then **Publish**.
3. **Enable Anonymous Sign-In** — Firebase Console → **Authentication → Sign-in method → Anonymous** → Enable.
4. **Supabase**: enable **Anonymous sign-ins** (Dashboard → Authentication → Sign In/Up) and create the two storage buckets + the policies listed above. Without anonymous sign-in Supabase returns `Anonymous sign-ins are disabled`; without the storage policies uploads fail with `new row violates row-level security policy`.

The app's auth layer (`lib/auth.ts`) now waits for a signed-in session before touching Firestore, so once the rules are published everything works automatically — no code changes needed.

## ⌨️ Keyboard Shortcuts Reference

| Key | Action |
| :--- | :--- |
| `Space` | Play / Pause |
| `→` (Right Arrow) | Skip to next randomized track |
| `←` (Left Arrow) | Skip to previous track (or restart track if > 3s) |
| `M` | Toggle Mute / Unmute |
| `S` | Reshuffle upcoming queue |
| `F` or `L` | Toggle Favorite / Unfavorite |
| `Q` | Toggle Queue Drawer |
| `/` or `Ctrl+K` | Open Song Search Modal |
| `Esc` | Close any active modal or drawer |
