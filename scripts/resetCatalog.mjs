// Reset the Random Radio music catalog to zero:
//   1. Delete every document in Firestore 'songs'
//   2. Delete every file in Supabase Storage 'music' and 'artwork'
//
// Usage:
//   node scripts/resetCatalog.mjs            # interactive confirmation
//   node scripts/resetCatalog.mjs --yes      # skip confirmation
//   node scripts/resetCatalog.mjs --force    # allow non-default project ids
//
// Safety: refuses to run unless the .env.local project matches the Random
// Radio project (online-music-radio-24166 / mqzeqgcuyblutleguaof), so the
// Ride-It Supabase project can never be touched accidentally.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..');

const EXPECTED_FIREBASE_PROJECT = 'online-music-radio-24166';
const EXPECTED_SUPABASE_REF = 'mqzeqgcuyblutleguaof';

// ─── env parsing ──────────────────────────────────────────────────────────────

function readEnvLocal() {
  const filePath = join(REPO_ROOT, '.env.local');
  try {
    const raw = readFileSync(filePath, 'utf8');
    const env = {};
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      env[key] = value;
    }
    return env;
  } catch {
    return null;
  }
}

// ─── Firebase Firestore REST helpers ─────────────────────────────────────────

const IDENTITY_TOOLKIT = 'https://identitytoolkit.googleapis.com/v1/accounts:signUp';

async function signInAnonymously(apiKey) {
  const res = await fetch(`${IDENTITY_TOOLKIT}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true }),
  });
  if (!res.ok) {
    throw new Error(
      `Firebase anonymous sign-in failed (${res.status}). Enable Anonymous Sign-In in Firebase Console -> Authentication.`
    );
  }
  const json = await res.json();
  return json.idToken;
}

async function firestoreList(projectId, token, pageToken) {
  let url =
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/songs?pageSize=300`;
  if (pageToken) url += `&pageToken=${encodeURIComponent(pageToken)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    throw new Error(
      `Firestore list failed (${res.status}): publish firestore.rules in the Firebase Console first.`
    );
  }
  return res.json();
}

async function firestoreBatchDelete(projectId, token, names) {
  const writes = names.map((name) => ({ delete: { name } }));
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:commit`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ writes }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore commit failed (${res.status}): ${text.slice(0, 300)}`);
  }
}

async function deleteFirestoreSongs(apiKey, projectId) {
  const token = await signInAnonymously(apiKey);
  let deleted = 0;
  let pageToken;
  do {
    const { documents, nextPageToken } = await firestoreList(projectId, token, pageToken);
    if (!documents || documents.length === 0) break;
    const names = documents.map((d) => d.name);
    for (let i = 0; i < names.length; i += 400) {
      await firestoreBatchDelete(projectId, token, names.slice(i, i + 400));
    }
    deleted += names.length;
    pageToken = nextPageToken;
  } while (pageToken);
  return deleted;
}

// ─── Supabase Storage REST helpers ────────────────────────────────────────────

function supabaseHeaders(key) {
  return { apikey: key, Authorization: `Bearer ${key}` };
}

async function supabaseList(url, key, bucket) {
  const res = await fetch(`${url}/storage/v1/object/list/${bucket}`, {
    method: 'POST',
    headers: { ...supabaseHeaders(key), 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix: '', limit: 200, offset: 0, sortBy: { column: 'name', order: 'asc' } }),
  });
  if (!res.ok) return { error: res.status };
  return { items: await res.json() };
}

async function supabaseRemove(url, key, bucket, prefixes) {
  const res = await fetch(`${url}/storage/v1/object/${bucket}/remove`, {
    method: 'POST',
    headers: { ...supabaseHeaders(key), 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefixes }),
  });
  return { ok: res.ok, status: res.status };
}

async function deleteSupabaseBucket(url, key, bucket) {
  let removed = 0;
  let blocked = false;
  let offset = 0;
  for (;;) {
    const { items, error } = await supabaseList(url, key, bucket);
    if (error || !Array.isArray(items)) {
      blocked = true;
      break;
    }
    if (items.length === 0) break;
    const prefixes = items.map((o) => o.name).filter(Boolean);
    if (prefixes.length === 0) break;
    const result = await supabaseRemove(url, key, bucket, prefixes);
    if (!result.ok) {
      blocked = true;
      break;
    }
    removed += prefixes.length;
    offset += prefixes.length;
    if (items.length < 200) break;
  }
  return { removed, blocked };
}

// ─── main ─────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const yes = args.includes('--yes');
  const force = args.includes('--force');

  const env = readEnvLocal();
  if (!env) {
    console.error('✖ No .env.local found. Create it first (see .env.example).');
    process.exit(1);
  }

  const apiKey = env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!apiKey || !projectId) {
    console.error('✖ .env.local is missing Firebase API key / project id.');
    process.exit(1);
  }
  if (!supabaseUrl || !supabaseKey) {
    console.error('✖ .env.local is missing Supabase URL / key.');
    process.exit(1);
  }

  const supabaseRef = (supabaseUrl.match(/https:\/\/([^.]+)\.supabase\.co/) || [])[1] || 'unknown';

  console.log('────────────────────────────────────────────');
  console.log('  Catalog reset — project identity');
  console.log('────────────────────────────────────────────');
  console.log(`  Firebase project : ${projectId}`);
  console.log(`  Supabase ref     : ${supabaseRef}`);
  console.log('────────────────────────────────────────────');

  const isDefault =
    projectId === EXPECTED_FIREBASE_PROJECT && supabaseRef === EXPECTED_SUPABASE_REF;

  if (!isDefault && !force) {
    console.error(
      `✖ This does not look like the Random Radio project (expected ${EXPECTED_FIREBASE_PROJECT} / ${EXPECTED_SUPABASE_REF}).`
    );
    console.error('  Re-run with --force if you really want to reset this project.');
    process.exit(1);
  }
  if (force && !isDefault) {
    console.warn('⚠ --force: resetting a non-default project.');
  }

  if (!yes) {
    const rl = readline.createInterface({ input: stdin, output: stdout });
    const answer = await rl.question(
      'This permanently deletes ALL songs from Firestore and ALL files from the music/artwork buckets. Type "yes" to continue: '
    );
    rl.close();
    if (answer.trim().toLowerCase() !== 'yes') {
      console.log('Aborted.');
      process.exit(0);
    }
  }

  // Firestore songs
  console.log('\nDeleting Firestore songs…');
  try {
    const count = await deleteFirestoreSongs(apiKey, projectId);
    console.log(`✔ Deleted ${count} song document(s) from Firestore.`);
  } catch (err) {
    console.error(`✖ ${err.message}`);
  }

  // Supabase buckets
  for (const bucket of ['music', 'artwork']) {
    console.log(`Deleting Supabase storage bucket "${bucket}"…`);
    try {
      const { removed, blocked } = await deleteSupabaseBucket(supabaseUrl, supabaseKey, bucket);
      if (blocked) {
        console.warn(
          `⚠ Could not list/remove files in "${bucket}" (${blocked === true ? 'storage policies may not be published yet' : ''}).`
        );
      } else {
        console.log(`✔ Removed ${removed} file(s) from "${bucket}".`);
      }
    } catch (err) {
      console.error(`✖ ${err.message}`);
    }
  }

  console.log('\nDone.');
}

main().catch((err) => {
  console.error('Fatal:', err.message);
  process.exit(1);
});