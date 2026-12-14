// Prefer a real site example (including its named slots) over synthesized props.
export function exampleFor(entry, examples) {
  const match = examples.find(({ node }) => node.component === entry.id);
  if (match) return structuredClone(match.node);

  const props = [];
  for (const [name, field] of Object.entries(entry.props?.properties || {})) {
    const value = field.examples?.[0] ?? field.default ?? field.enum?.[0];
    if (value !== undefined) props.push([name, value]);
  }
  return { component: entry.id, props: Object.fromEntries(props), slots: {} };
}

export function matches(entry, query, provider) {
  const text = [entry.name, entry.id, entry.description, ...Object.keys(entry.props?.properties || {}), ...Object.keys(entry.slots || {})].join(' ');
  return (!provider || provider === entry.provider) && text.toLowerCase().includes(query.trim().toLowerCase());
}

// Storage belongs to the browser. Never trust a saved record as renderer state.
export const maxReplays = 8;
export function readReplays(value) {
  const list = JSON.parse(value || '[]');
  if (!Array.isArray(list)) return [];
  return list.filter(item => item && typeof item.name === 'string' && item.name.length <= 64 &&
    typeof item.source === 'string' && item.source.trim() && new TextEncoder().encode(item.source).length <= 65536)
    .slice(0, maxReplays).map(({ name, source }) => ({ name, source }));
}

export function addReplay(list, name, source) {
  return [{ name: name.trim(), source }, ...list.filter(item => item.source !== source)].slice(0, maxReplays);
}
