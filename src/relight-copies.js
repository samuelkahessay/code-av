const edgeSuffix = '-edge';
const maskSuffix = '-mask';
const separator = '-';

export function relightCopy(markup, id) {
  const own = new Set(Array.from(markup.matchAll(/ id="([^"]+)"/g), (m) => m[1]));
  const suffix = separator + id;
  return {
    edge: id + edgeSuffix,
    mask: id + maskSuffix,
    markup: markup.replace(/( id="|url\(#|href="#)([\w.-]+)/g, (all, lead, name) =>
      own.has(name) ? lead + name + suffix : all),
  };
}

const elements = (node) => Array.from(node.childNodes).filter((child) => child.nodeType === 1);

function switchesTo(group, display) {
  const [first] = elements(group);
  return group.tagName === 'g' && first?.tagName === 'set' &&
    first.getAttribute('attributeName') === 'display' && first.getAttribute('to') === display;
}

function changeOfLight([edge, mask, before, after], outerSuffix) {
  if (edge.tagName !== 'radialGradient' || mask.tagName !== 'mask') return;
  if (!switchesTo(before, 'none') || !switchesTo(after, 'inline')) return;
  const name = mask.getAttribute('id') ?? '',
    maskEnding = maskSuffix + outerSuffix;
  if (!name.endsWith(maskEnding) || after.getAttribute('mask') !== 'url(#' + name + ')') return;
  const id = name.slice(0, -maskEnding.length);
  if (edge.getAttribute('id') !== id + edgeSuffix + outerSuffix) return;
  const drawn = new Set(Array.from(before.getElementsByTagName('*'), (node) => node.getAttribute('id')));
  return { outerSuffix, copySuffix: separator + id + outerSuffix, drawn };
}

export function findCopies(root) {
  const copies = new Map(),
    sources = new Map();
  const record = (id, innerFirst) => {
    const found = new Set();
    for (const { outerSuffix, copySuffix, drawn } of innerFirst) {
      if (!id.endsWith(copySuffix)) continue;
      const original = id.slice(0, -copySuffix.length) + outerSuffix;
      if (!drawn.has(original)) continue;
      for (const source of [original, ...(sources.get(original) ?? [])]) found.add(source);
    }
    sources.set(id, found);
    for (const source of found) {
      if (!copies.has(source)) copies.set(source, []);
      copies.get(source).push({ id, innermostLight: innerFirst[0] });
    }
  };
  const walk = (parent, innerFirst) => {
    const nodes = elements(parent);
    for (const [i, node] of nodes.entries()) {
      const light = i >= 3 && node.tagName === 'g' && changeOfLight(nodes.slice(i - 3, i + 1), innerFirst[0]?.copySuffix ?? '');
      const inside = light ? [light, ...innerFirst] : innerFirst;
      const id = node.getAttribute('id');
      if (id && inside.length) record(id, inside);
      walk(node, inside);
    }
  };
  walk(root, []);
  return copies;
}

export function actionTargets({ animations, copies }, id) {
  const targets = [animations.get(id)];
  for (const copy of copies.get(id) ?? []) {
    if (animations.has(copy.id)) targets.push(animations.get(copy.id));
  }
  return targets;
}

export function mouthTargets({ groups, copies }, { mouth, rest }) {
  const targets = [{ mouth, rest }];
  for (const { id, innermostLight } of copies.get(mouth) ?? []) {
    const group = groups.get(id);
    if (!group?.hidden || group.transformed) continue;
    const paired = copies.get(rest)?.find((copy) => copy.innermostLight === innermostLight)?.id;
    targets.push({ mouth: id, rest: groups.get(paired)?.hidden === false ? paired : undefined });
  }
  return targets;
}
