// Read-only catalog reconciliation. This module does not connect to a database.
export function compareCatalog(source, mirror) {
  const digest = /^[0-9a-f]{64}$/;
  function group(rows) {
    if (!Array.isArray(rows)) throw new TypeError('Invalid snapshot');
    const codes = new Map();
    let unkeyedPublic = 0;
    for (const row of rows) {
      if (!row || typeof row.published !== 'boolean') throw new TypeError('Missing publication status');
      if (row.code_hash === null) {
        if (row.published) unkeyedPublic++;
        continue;
      }
      if (typeof row.code_hash !== 'string' || !digest.test(row.code_hash) ||
          typeof row.field_hash !== 'string' || !digest.test(row.field_hash)) {
        throw new TypeError('Invalid snapshot digest');
      }
      const prior = codes.get(row.code_hash);
      codes.set(row.code_hash, prior ? { ...prior, count: prior.count + 1 } : { ...row, count: 1 });
    }
    return { codes, unkeyedPublic };
  }
  const a = group(source), b = group(mirror);
  const result = { sourceUnkeyedPublic: a.unkeyedPublic, mirrorUnkeyedPublic: b.unkeyedPublic,
    sourcePublicOnly: 0, mirrorPublicOnly: 0, publicationMismatch: 0, fieldsDiffer: 0,
    matches: 0, duplicateOrAmbiguous: 0 };
  for (const code of new Set([...a.codes.keys(), ...b.codes.keys()])) {
    const left = a.codes.get(code), right = b.codes.get(code);
    if ((left?.count ?? 0) > 1 || (right?.count ?? 0) > 1) { result.duplicateOrAmbiguous++; continue; }
    if (left && right) {
      if (left.published !== right.published) result.publicationMismatch++;
      else if (left.published) result[left.field_hash === right.field_hash ? 'matches' : 'fieldsDiffer']++;
    } else if (left?.published) result.sourcePublicOnly++;
    else if (right?.published) result.mirrorPublicOnly++;
  }
  return result;
}
