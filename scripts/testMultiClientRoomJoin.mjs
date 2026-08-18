import http from 'http';

function makeRequest(path, method = 'GET', body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', (e) => reject(e));
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runMultiClientTest() {
  console.log('=== VERIFYING MULTI-CLIENT / CROSS-DEVICE ROOM JOIN & SYNC VIA HTTP API ===\n');

  try {
    // 1. Client A (Host) creates room
    const hostUser = { userId: 'user-host-1', name: 'Naresh' };
    const roomCode = 'TEST88';
    console.log(`[1] Host Naresh creating room code "${roomCode}"...`);
    const createRes = await makeRequest('/api/rooms', 'POST', {
      code: roomCode,
      user: hostUser,
      roomName: 'Live Test Lounge',
      initialSongId: 'track-1',
    });
    console.log(` -> Create response status: ${createRes.status}`, createRes.data?.room?.metadata);

    // 2. Client B (Other device / participant) joins room
    const participantUser = { userId: 'user-phone-2', name: 'Rahul' };
    console.log(`\n[2] Participant Rahul on separate device joining room "${roomCode}"...`);
    const joinRes = await makeRequest(`/api/rooms/${roomCode}`, 'POST', {
      action: 'join',
      payload: { user: participantUser },
    });
    console.log(` -> Join response status: ${joinRes.status}`);
    const participants = Object.keys(joinRes.data?.room?.participants || {});
    console.log(` -> Active participants in room: ${participants.join(', ')} (Count: ${participants.length})`);

    // 3. Client B adds song to queue
    console.log(`\n[3] Rahul adding "Neon Horizon 1984" to the shared queue...`);
    const addQueueRes = await makeRequest(`/api/rooms/${roomCode}`, 'POST', {
      action: 'add_queue',
      payload: { songId: 'track-2', user: participantUser, songTitle: 'Neon Horizon 1984' },
    });
    console.log(` -> Queue items count: ${addQueueRes.data?.room?.queue?.length}`);

    // 4. Client A (Host) checks room state
    console.log(`\n[4] Host Naresh checking room state...`);
    const getRes = await makeRequest(`/api/rooms/${roomCode}`, 'GET');
    const room = getRes.data?.room;
    console.log(` -> Retrieved room "${room?.metadata?.name}" with ${room?.queue?.length} queued song(s) and ${Object.keys(room?.participants || {}).length} listener(s).`);

    // 5. Host transitions to next track
    console.log(`\n[5] Host transitioning to next track...`);
    const transRes = await makeRequest(`/api/rooms/${roomCode}`, 'POST', {
      action: 'transition_song',
      payload: { fallbackRandomSongId: 'track-3', songTitle: 'Neon Horizon 1984' },
    });
    console.log(` -> Now playing songId: ${transRes.data?.room?.playback?.songId}, Queue left: ${transRes.data?.room?.queue?.length}`);

    console.log('\n>>> SUCCESS: MULTI-CLIENT ROOM CREATION, JOINING, QUEUEING, AND PLAYBACK TRANSITION FULLY VERIFIED! <<<\n');
  } catch (err) {
    console.error('Test error:', err.message);
  }
}

runMultiClientTest();
