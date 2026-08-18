// Fisher-Yates shuffle implementation
function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Generates a new shuffled cycle ensuring the first item is not the same as lastPlayedId
function generateShuffledCycle(songs, lastPlayedId) {
  if (songs.length === 0) return [];
  if (songs.length === 1) return [...songs];

  const shuffled = shuffleArray(songs);

  if (lastPlayedId && shuffled[0].id === lastPlayedId && shuffled.length > 1) {
    const swapIndex = shuffled.length > 2 
      ? 1 + Math.floor(Math.random() * (shuffled.length - 1))
      : 1;
    [shuffled[0], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[0]];
  }

  return shuffled;
}

function createMockSong(id, title, genre = 'Lo-Fi') {
  return {
    id,
    title,
    artist: 'Test Artist',
    genre,
    audioUrl: `/audio/${id}.wav`,
    artworkUrl: 'https://example.com/art.jpg',
    duration: 180,
  };
}

console.log('=== RUNNING RANDOM RADIO SHUFFLE & CONTINUOUS PLAY ENGINE TESTS ===\n');

let passed = 0;
let total = 0;

function assert(condition, name) {
  total++;
  if (condition) {
    console.log(`[PASS] ${name}`);
    passed++;
  } else {
    console.error(`[FAIL] ${name}`);
    process.exitCode = 1;
  }
}

// 1. Empty catalog test
const emptyCycle = generateShuffledCycle([], null);
assert(emptyCycle.length === 0, 'Empty catalog returns empty cycle gracefully');

// 2. Single song catalog test
const singleSong = [createMockSong('song-1', 'Only Song')];
const singleCycle1 = generateShuffledCycle(singleSong, null);
const singleCycle2 = generateShuffledCycle(singleSong, 'song-1');
assert(singleCycle1.length === 1 && singleCycle1[0].id === 'song-1', 'Single song cycle returns that song');
assert(singleCycle2.length === 1 && singleCycle2[0].id === 'song-1', 'Single song continues playing repeatedly without error');

// 3. Two songs catalog test (alternation without immediate duplicate)
const twoSongs = [createMockSong('A', 'Song A'), createMockSong('B', 'Song B')];
let twoSongSuccess = true;
for (let i = 0; i < 50; i++) {
  const cycleA = generateShuffledCycle(twoSongs, 'A');
  if (cycleA[0].id === 'A') twoSongSuccess = false;
  const cycleB = generateShuffledCycle(twoSongs, 'B');
  if (cycleB[0].id === 'B') twoSongSuccess = false;
}
assert(twoSongSuccess, 'Two-song library never starts next cycle with same song across 50 iterations');

// 4. N songs catalog test (Boundary duplicate prevention & permutation completeness)
const tenSongs = Array.from({ length: 10 }, (_, i) => createMockSong(`song-${i}`, `Track ${i}`));
let boundarySuccess = true;
for (let i = 0; i < 100; i++) {
  const lastPlayed = `song-${i % 10}`;
  const newCycle = generateShuffledCycle(tenSongs, lastPlayed);
  if (newCycle.length !== 10) boundarySuccess = false;
  if (newCycle[0].id === lastPlayed) boundarySuccess = false;

  const uniqueIds = new Set(newCycle.map((s) => s.id));
  if (uniqueIds.size !== 10) boundarySuccess = false;
}
assert(boundarySuccess, '10-song catalog produces valid 10-track permutation with boundary duplicate prevention across 100 cycles');

console.log(`\n=== RESULTS: ${passed}/${total} TESTS PASSED ===\n`);
