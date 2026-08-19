// Cover Art Archive — official artwork for MusicBrainz releases/release-groups.

export async function fetchCoverArt(
  releaseId?: string,
  releaseGroupId?: string
): Promise<{ dataUrl: string; mime: string; source: string } | null> {
  if (!releaseId && !releaseGroupId) return null;

  const candidates: { url: string; source: string }[] = [];
  if (releaseId) {
    candidates.push({
      url: `https://coverartarchive.org/release/${encodeURIComponent(releaseId)}/front-500`,
      source: 'Cover Art Archive (album)',
    });
  }
  if (releaseGroupId) {
    candidates.push({
      url: `https://coverartarchive.org/release-group/${encodeURIComponent(releaseGroupId)}/front-500`,
      source: 'Cover Art Archive (release group)',
    });
  }

  for (const { url, source } of candidates) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.startsWith('image/')) continue;
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength === 0 || bytes.byteLength > 5 * 1024 * 1024) continue;
      const mime = contentType.split(';')[0] || 'image/jpeg';
      const dataUrl = `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
      return { dataUrl, mime, source };
    } catch (e) {
      // try next candidate
    }
  }

  return null;
}