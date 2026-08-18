import http from 'http';

function checkUrl(path) {
  return new Promise((resolve) => {
    http.get(`http://localhost:3000${path}`, (res) => {
      console.log(`[HTTP ${res.statusCode}] ${path} (${res.headers['content-type']}, ${res.headers['content-length']} bytes)`);
      resolve(res.statusCode === 200);
    }).on('error', (err) => {
      console.error(`[ERROR] ${path}:`, err.message);
      resolve(false);
    });
  });
}

async function verifyAll() {
  console.log('=== VERIFYING HTTP AUDIO ENDPOINTS ===');
  const tracks = [
    '/audio/midnight-lofi.wav',
    '/audio/neon-synthwave.wav',
    '/audio/ambient-cosmos.wav',
    '/audio/sunset-chill.wav',
    '/audio/tokyo-rain.wav',
    '/audio/retro-pulse.wav',
    '/audio/acoustic-breeze.wav',
    '/audio/astral-drift.wav',
  ];

  let success = true;
  for (const track of tracks) {
    const ok = await checkUrl(track);
    if (!ok) success = false;
  }

  if (success) {
    console.log('\n>>> ALL 8 AUDIO ENDPOINTS ARE PROPERLY SERVED & ACCESSIBLE! <<<\n');
  } else {
    console.error('\n>>> SOME AUDIO ENDPOINTS FAILED! <<<\n');
    process.exitCode = 1;
  }
}

verifyAll();
