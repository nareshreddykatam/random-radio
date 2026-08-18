# 📻 Random Radio — Infinite Continuous Online Music Player & Real-Time Listening Rooms

A modern, production-grade web application that operates both as a personal online radio station and a **collaborative real-time listening room** platform where friends can stream and queue music together in near real-time.

---

## 🌟 Key Features

### 🎧 1. Solo Radio Station (Random Radio)
* **Continuous Automated Playback**: Indefinitely plays music using the real HTML5 Audio API via the `ended` event.
* **Fisher-Yates Shuffled Queue**: Cycle-exhausted shuffling with cycle boundary duplicate prevention ($E \to E$ prevention).
* **Guaranteed Playable Audio**: 8 locally synthesized 44.1kHz stereo audio tracks in `public/audio/` across Lo-Fi, Synthwave, Ambient, Acoustic, Electronic, and Jazz.
* **Resilient Error Recovery**: Auto-skips broken tracks within 800ms with a non-blocking toast.
* **Interactive Player UI**: Ambient glowing backdrop, vinyl record cover animations, interactive scrubber with buffer and hover timestamp preview, and responsive volume controls.
* **Search, Genres, & Favorites**: Instant multi-field search, genre pill filters, persistent favorites, and timestamped history.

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
│   └── room/
│       └── [roomCode]/
│           └── page.tsx           # Direct route for shareable listening rooms
├── components/
│   ├── navigation/
│   │   ├── Header.tsx             # Brand, live on-air indicator, Rooms trigger
│   │   └── GenreBar.tsx           # Scrollable genre filter pills
│   ├── player/
│   │   ├── AlbumArt.tsx           # Dynamic vinyl glow & cover artwork
│   │   ├── AudioVisualizer.tsx    # Responsive animated rhythm wave bars
│   │   ├── PlayerControls.tsx     # Hero play/pause, skip, shuffle, repeat, favorite
│   │   ├── ProgressBar.tsx        # Interactive scrubber with buffer bar and hover tooltip
│   │   ├── RandomRadioApp.tsx     # Master orchestrator (Solo vs Room view toggle)
│   │   ├── TrackInfo.tsx          # Track title, artist, album, genre badge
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
│   │   ├── FavoritesModal.tsx     # Saved favorites dialog
│   │   └── HistoryModal.tsx       # Recently played tracks history
│   └── modals/
│       ├── ShortcutsModal.tsx     # Keyboard shortcuts cheat-sheet
│       ├── SongUploadModal.tsx    # Custom song / broadcast uploader
│       └── StartRadioOverlay.tsx  # Initial autoplay unlock splash
├── data/
│   └── mockSongs.ts               # Curated catalog with verified metadata & local audio
├── hooks/
│   ├── useAudioPlayer.ts          # Solo mode HTML5 Audio player engine
│   ├── useFavorites.ts            # Reactive localStorage favorites
│   ├── useKeyboardShortcuts.ts    # Global keyboard listener
│   ├── useMediaSession.ts         # Browser Media Session API bindings
│   ├── useRecentlyPlayed.ts       # History stack capped at 50 tracks
│   ├── useRoom.ts                 # Room state subscription, presence, queue, and chat
│   ├── useRoomPlayback.ts         # Authoritative room playback synchronizer & drift corrector
│   └── useShuffleQueue.ts         # Fisher-Yates randomization & cycle boundary engine
├── lib/
│   ├── dataProvider.ts            # Unified data provider (Firebase + Mock + Custom)
│   ├── firebase.ts                # Firebase client init (Firestore + Storage + RTDB)
│   ├── firestore.ts               # Firestore CRUD operations for 'songs' collection
│   ├── roomService.ts             # Realtime Database + BroadcastChannel room coordinator
│   ├── storage.ts                 # Firebase Storage uploader for audio & artwork
│   └── utils.ts                   # Formatting and Tailwind merge utilities
├── public/
│   ├── audio/                     # Local 44.1kHz stereo audio tracks
│   └── manifest.json              # PWA manifest
├── scripts/
│   ├── generateDemoAudio.mjs      # Synthesis script for pristine audio assets
│   ├── testRoomSync.mjs           # Unit test suite for room sync & drift math
│   ├── testShuffleEngine.mjs      # Algorithmic test suite for shuffle logic
│   └── verifyAudioEndpoints.mjs   # HTTP verification script for audio assets
└── types/
    ├── music.ts                   # Music data models
    └── room.ts                    # Realtime room & playback state models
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
node scripts/verifyAudioEndpoints.mjs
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

## 🔥 Firebase Realtime Database Configuration (Optional)

Random Radio includes a multi-tab `BroadcastChannel` coordinator that enables listening rooms locally with zero configuration. For multi-device internet rooms, configure Firebase Realtime Database:

Create a `.env.local` file:
```env
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSy...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project
NEXT_PUBLIC_FIREBASE_DATABASE_URL=https://your-project-default-rtdb.firebaseio.com
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789
NEXT_PUBLIC_FIREBASE_APP_ID=1:123456789:web:abcdef
```

### Firebase Realtime Database Security Rules
```json
{
  "rules": {
    "rooms": {
      "$roomCode": {
        ".read": true,
        ".write": true
      }
    }
  }
}
```

---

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
