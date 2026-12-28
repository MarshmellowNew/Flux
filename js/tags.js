// Название, артист и обложка из самого файла: ID3 (mp3) и атомы MP4 (m4a). Без библиотек.
const bytes = async (file, from, to) => new Uint8Array(await file.slice(from, to).arrayBuffer());
const u32 = (b, i) => (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0;
const safe = (b, i) => (b[i] & 127) << 21 | (b[i + 1] & 127) << 14 | (b[i + 2] & 127) << 7 | (b[i + 3] & 127);
const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));

// в старых русских mp3 кириллица записана в windows-1251, а помечена как латиница
function text(b, encoding) {
  let name = ['latin1', 'utf-16', 'utf-16be', 'utf-8'][encoding] || 'utf-8';
  if (encoding === 0) {
    try { return clean(new TextDecoder('utf-8', { fatal: true }).decode(b)); } catch {}
    const high = b.filter(x => x >= 0xc0).length, letters = b.filter(x => x > 64).length;
    name = high > 1 && high > letters / 3 ? 'windows-1251' : 'windows-1252';
  }
  return clean(new TextDecoder(name).decode(b));
}
const clean = s => s.replace(/\0+$/, '').split('\0')[0].trim();

async function id3v2(file) {
  const head = await bytes(file, 0, 10);
  if (ascii(head, 0, 3) !== 'ID3') return null;
  const version = head[3], size = safe(head, 6);
  if (version < 3 || size > 12e6) return null;
  const b = await bytes(file, 10, 10 + size), out = {};
  const names = { TIT2: 'title', TPE1: 'artist', TALB: 'album', TCON: 'genre' };
  let i = head[5] & 0x40 ? (version === 4 ? safe(b, 0) : u32(b, 0) + 4) : 0;
  while (i + 10 <= b.length && b[i]) {
    const id = ascii(b, i, 4), len = version === 4 ? safe(b, i + 4) : u32(b, i + 4);
    const data = b.subarray(i + 10, i + 10 + len);
    i += 10 + len;
    if (names[id]) out[names[id]] = text(data.subarray(1), data[0]).replace(/^\(\d+\)/, '');
    else if (id === 'APIC' && !out.picture) {
      const enc = data[0]; let p = data.indexOf(0, 1);
      const type = ascii(data, 1, p - 1);
      p += 2; // конец mime и тип картинки
      if (enc === 1 || enc === 2) { while (p + 1 < data.length && (data[p] || data[p + 1])) p += 2; p += 2; }
      else p = data.indexOf(0, p) + 1;
      out.picture = new Blob([data.slice(p)], { type: type.includes('/') ? type : 'image/jpeg' });
    }
  }
  return out;
}
async function id3v1(file) {
  if (file.size < 128) return null;
  const b = await bytes(file, file.size - 128);
  if (ascii(b, 0, 3) !== 'TAG') return null;
  return { title: text(b.subarray(3, 33), 0), artist: text(b.subarray(33, 63), 0), album: text(b.subarray(63, 93), 0) };
}
async function mp4(file) {
  if (ascii(await bytes(file, 4, 8), 0, 4) !== 'ftyp') return null;
  // ищем moov среди атомов верхнего уровня, не читая весь файл
  let at = 0;
  while (at + 8 <= file.size) {
    const h = await bytes(file, at, at + 8), size = u32(h, 0);
    if (size < 8) return null;
    if (ascii(h, 4, 4) === 'moov') return size > 2e7 ? null : items(await bytes(file, at, at + size));
    at += size;
  }
  return null;
}
function items(b) {
  const out = {}, names = { '\xa9nam': 'title', '\xa9ART': 'artist', '\xa9alb': 'album', '\xa9gen': 'genre' };
  const walk = (from, to) => {
    for (let i = from; i + 8 <= to;) {
      const size = u32(b, i), id = ascii(b, i + 4, 4);
      if (size < 8) return;
      if (['moov', 'udta', 'ilst'].includes(id)) walk(i + 8, i + size);
      else if (id === 'meta') walk(i + 12, i + size);
      else if ((names[id] || id === 'covr') && ascii(b, i + 12, 4) === 'data') {
        const data = b.slice(i + 24, i + 8 + u32(b, i + 8));
        if (id === 'covr') out.picture = new Blob([data], { type: u32(b, i + 16) === 14 ? 'image/png' : 'image/jpeg' });
        else out[names[id]] = clean(new TextDecoder().decode(data));
      }
      i += size;
    }
  };
  walk(0, b.length);
  return out;
}
export async function readTags(file) {
  try { return await id3v2(file) || await mp4(file) || await id3v1(file) || {}; } catch { return {}; }
}
// уменьшаем обложку, чтобы не занимала память телефона
export async function smallCover(blob) {
  try {
    const img = await createImageBitmap(blob), k = Math.min(1, 500 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .85);
  } catch { return ''; }
}
