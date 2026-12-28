// MD5 нужен только для входа в Navidrome (протокол Subsonic): в WebCrypto его нет
export function md5(str) {
  const msg = new TextEncoder().encode(str), len = ((msg.length + 8 >> 6) + 1) * 16, w = new Uint32Array(len);
  msg.forEach((b, i) => w[i >> 2] |= b << (i % 4 * 8));
  w[msg.length >> 2] |= 0x80 << (msg.length % 4 * 8);
  w[len - 2] = msg.length * 8;
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let o = 0; o < len; o += 16) {
    let [a, b, c, d] = h;
    for (let i = 0; i < 64; i++) {
      const r = i >> 4;
      const f = r === 0 ? (b & c) | (~b & d) : r === 1 ? (d & b) | (~d & c) : r === 2 ? b ^ c ^ d : c ^ (b | ~d);
      const g = r === 0 ? i : r === 1 ? (5 * i + 1) % 16 : r === 2 ? (3 * i + 5) % 16 : (7 * i) % 16;
      const x = (a + f + K[i] + w[o + g]) >>> 0, s = S[r * 4 + i % 4];
      [a, d, c] = [d, c, b];
      b = (b + ((x << s) | (x >>> (32 - s)))) >>> 0;
    }
    h = [a, b, c, d].map((v, i) => (h[i] + v) >>> 0);
  }
  return h.map(v => [0, 8, 16, 24].map(s => ((v >>> s) & 255).toString(16).padStart(2, '0')).join('')).join('');
}
