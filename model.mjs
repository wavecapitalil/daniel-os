export const groups = Object.freeze([
  ['projects', 'פרויקטים'], ['tasks', 'משימות'],
  ['research', 'סטטוס מחקרים'], ['sessions', 'סיכומי עבודה']
]);

export function validateDashboard(input) {
  if (!input || input.schemaVersion !== 1) throw Error('Unsupported schemaVersion');
  const ids = new Set();
  for (const [key] of groups) {
    if (!Array.isArray(input[key])) throw Error('Missing collection: ' + key);
    for (const item of input[key]) {
      if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id) ||
          typeof item.title !== 'string' || !item.title.trim() ||
          ['status', 'detail'].some(name => item[name] !== undefined && typeof item[name] !== 'string')) {
        throw Error('Invalid or duplicate record in ' + key);
      }
      ids.add(item.id);
    }
  }
  return input;
}

const normalize = value => value.normalize('NFKC').trim().toLocaleLowerCase('he');
export function matchRecords(items, query) {
  const terms = normalize(query).split(/\s+/u).filter(Boolean);
  return items.filter(item => {
    const text = normalize([item.title, item.status, item.detail].filter(Boolean).join(' '));
    return terms.every(term => text.includes(term));
  });
}
