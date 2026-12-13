export function parseBadgeActions(reply: string) {
  const normalize = (code: string) => code.trim().toLowerCase().replace(/\s+/g, '_');
  const awards = [...reply.matchAll(/\[BADGE:\s*([^|\]]+)\|([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/gi)]
    .map(m => ({ code: normalize(m[1]), name: m[2].trim(), icon: m[3].trim(), description: m[4].trim(), awarded_by: 'ai' }))
    .filter(b => /^[a-z0-9_]{1,80}$/.test(b.code));
  const removals = [...reply.matchAll(/\[BADGE_REMOVE:\s*([^\]]+)\]/gi)]
    .map(m => normalize(m[1])).filter(code => /^[a-z0-9_]{1,80}$/.test(code));
  return { awards, removals };
}