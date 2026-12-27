const maskSuffix = '-mask';
const separator = '-';

export function relightCopy(markup, id) {
  const own = new Set(Array.from(markup.matchAll(/ id="([^"]+)"/g), (m) => m[1]));
  const suffix = separator + id;
  return {
    edge: id + '-edge',
    mask: id + maskSuffix,
    markup: markup.replace(/( id="|url\(#|href="#)([\w.-]+)/g, (all, lead, name) =>
      own.has(name) ? lead + name + suffix : all),
  };
}

function isRelightCopy(id, base, suffixes) {
  if (!id.startsWith(base + separator)) return false;
  const boundaries = new Set([base.length]);
  for (const start of boundaries) {
    for (const suffix of suffixes) {
      if (!id.startsWith(suffix, start)) continue;
      const end = start + suffix.length;
      if (end === id.length) return true;
      boundaries.add(end);
    }
  }
  return false;
}

function copyIds(base, targets, ids) {
  const suffixes = [...ids]
    .filter((id) => id.endsWith(maskSuffix))
    .map((id) => separator + id.slice(0, -maskSuffix.length));
  return [...targets.keys()].filter((id) => isRelightCopy(id, base, suffixes));
}

export function actionTargets({ animations, ids }, id) {
  return [id, ...copyIds(id, animations, ids)].map((name) => animations.get(name));
}

export function mouthTargets({ groups, ids }, { mouth, rest }) {
  const targets = [{ mouth, rest }];
  for (const id of copyIds(mouth, groups, ids)) {
    const group = groups.get(id);
    if (!group.hidden || group.transformed) continue;
    const paired = rest && rest + id.slice(mouth.length);
    targets.push({ mouth: id, rest: groups.get(paired)?.hidden === false ? paired : undefined });
  }
  return targets;
}
