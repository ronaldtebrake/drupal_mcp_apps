import { randomBytes } from 'node:crypto';

// A client without an inline app view can hand its answer to the local viewer.
// Keep only supplied source and question in RAM, never the Drupal session,
// catalog or tool response. A fragment keeps the ticket out of request URLs.
export function createAnswers(now = Date.now) {
  const entries = new Map();
  const prune = () => {
    for (const [id, item] of entries) if (item.expires <= now()) entries.delete(id);
  };
  return {
    add({ program, question }) {
      if (typeof program !== 'string' || !program.trim() || Buffer.byteLength(program) > 65536
        || (question !== undefined && (typeof question !== 'string' || Buffer.byteLength(question) > 4000))) return;
      prune();
      if (entries.size >= 16) entries.delete(entries.keys().next().value);
      const ticket = randomBytes(24).toString('hex');
      entries.set(ticket, { expires: now() + 600000, args: { program, question } });
      return ticket;
    },
    take(ticket) {
      prune();
      const entry = entries.get(ticket);
      entries.delete(ticket);
      return entry?.args;
    },
  };
}
