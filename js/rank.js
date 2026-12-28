// насколько результат похож на то, что набрали: созвучное («Lizer» → «Lazer») не считается
const TR = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya' };
export const plain = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[а-я]/g, c => TR[c]).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function nameScore(query, name) {
  const q = plain(query), n = plain(name);
  if (!q || !n) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 80;
  return ` ${n}`.includes(` ${q}`) ? 70 : 0;
}
export function score(query, t) {
  const a = nameScore(query, t.artist), title = nameScore(query, t.title);
  if (a) return a + (title ? 5 : 0);
  if (title) return title - 30;
  // все слова запроса есть в «артист + название»
  const hay = ` ${plain(`${t.artist} ${t.title}`)}`;
  return plain(query).split(' ').every(w => hay.includes(` ${w}`)) && plain(query) ? 35 : 0;
}
// сначала самое похожее; strict — выбросить всё непохожее, даже если больше ничего нет
export function rank(query, list, strict = false) {
  const scored = list.map((t, i) => [score(query, t), i, t]);
  const hits = scored.filter(x => x[0]);
  return (hits.length || strict ? hits : scored).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[2]);
}
