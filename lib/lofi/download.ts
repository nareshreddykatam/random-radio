// Browser download helper for Lo-Fi files. Downloads via a blob + object URL
// so the file is named properly and works on mobile browsers.
import { buildLoFiFileName } from './lofiCore';

export async function downloadLoFiBlob(url: string, title: string): Promise<void> {
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error('Could not download the Lo-Fi file.');
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = buildLoFiFileName(title);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
}