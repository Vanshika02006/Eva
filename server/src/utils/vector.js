export function cosine(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

const STOP = new Set('a an the and or but if then so to of in on at for with from by is are was were be been am i me my you your it its this that these those we our they them he she his her do did does have has had not no yes just really very can could would should will about into out up down over again what when where why how all any some more most other such only own same than too s t don now im ive dont cant'.split(' '));

export function keywords(text) {
  return [...new Set(String(text).toLowerCase().match(/[a-z][a-z']{2,}/g) || [])]
    .map((w) => w.replace(/'s$/, ''))
    .filter((w) => !STOP.has(w));
}

/** Keyword-overlap similarity (Jaccard), used when embeddings are unavailable. */
export function keywordSimilarity(a, b) {
  const A = new Set(keywords(a));
  const B = new Set(keywords(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}
