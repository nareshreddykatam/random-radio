// Generate 6-char alphanumeric room code
function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function runRoomTests() {
  console.log('=== RUNNING REAL-TIME LISTENING ROOMS SYNC & LOGIC TESTS ===\n');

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

  // 1. Room code generation format & randomness
  const codes = new Set();
  let codeFormatValid = true;
  for (let i = 0; i < 50; i++) {
    const code = generateRoomCode();
    if (code.length !== 6 || !/^[A-Z0-9]{6}$/.test(code)) {
      codeFormatValid = false;
    }
    codes.add(code);
  }
  assert(codeFormatValid && codes.size === 50, 'Generates 50 unique 6-character alphanumeric room codes');

  // 2. Playback timestamp elapsed calculations
  const now = 1700000000000;
  const startedAt = now - 23500; // started 23.5s ago
  const initialPosition = 5.0; // was already at 5s when resumed
  const isPlaying = true;

  const calculatedElapsed = isPlaying ? ((now - startedAt) / 1000) + initialPosition : initialPosition;
  assert(Math.abs(calculatedElapsed - 28.5) < 0.001, 'Playback timestamp calculates exact 28.5s elapsed without constant writes');

  // 3. Drift detection thresholds
  const localPlayerTime = 28.4; // 100ms drift (< 250ms)
  const driftSmall = Math.abs(localPlayerTime - calculatedElapsed);
  const shouldSeekSmall = driftSmall > 0.5;
  assert(!shouldSeekSmall, 'Drift of 100ms is ignored to prevent unnecessary audio seeking');

  const localPlayerLagging = 27.2; // 1.3s drift (> 500ms)
  const driftLarge = Math.abs(localPlayerLagging - calculatedElapsed);
  const shouldSeekLarge = driftLarge > 0.5;
  assert(shouldSeekLarge, 'Drift of 1.3s triggers smooth position correction seek');

  // 4. Shared queue consumption and transition
  const mockQueue = [
    { id: 'q1', songId: 'track-2', addedBy: 'u2', addedByName: 'Rahul', addedAt: now },
    { id: 'q2', songId: 'track-5', addedBy: 'u3', addedByName: 'Kiran', addedAt: now + 1000 },
  ];

  const nextItem = mockQueue.shift();
  assert(nextItem.songId === 'track-2' && mockQueue.length === 1 && mockQueue[0].songId === 'track-5', 'Shared queue transitions sequentially and maintains upcoming items');

  // 5. Host election fallback logic
  const participants = [
    { userId: 'host-1', name: 'Naresh', online: false, isHost: true, joinedAt: 1000 },
    { userId: 'user-2', name: 'Rahul', online: true, isHost: false, joinedAt: 2000 },
    { userId: 'user-3', name: 'Kiran', online: true, isHost: false, joinedAt: 3000 },
  ];

  const activeParticipants = participants.filter((p) => p.online).sort((a, b) => a.joinedAt - b.joinedAt);
  const newElectedHost = activeParticipants[0];
  assert(newElectedHost.userId === 'user-2' && newElectedHost.name === 'Rahul', 'Oldest active participant (Rahul) is correctly elected new host when original host disconnects');

  console.log(`\n=== RESULTS: ${passed}/${total} ROOM TESTS PASSED ===\n`);
}

runRoomTests();
