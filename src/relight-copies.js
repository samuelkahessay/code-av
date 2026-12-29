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
  return { id, copySuffix: separator + id + outerSuffix };
}

function includesLightsInOrder(lights, wanted) {
  let next = 0;
  for (const { id } of lights) if (id === wanted[next]?.id) next++;
  return next === wanted.length;
}

export function findCopies(root) {
  const copies = new Map();
  const link = (before, after) => {
    const sources = Map.groupBy(before, (part) => part.name);
    for (const { id, name, lights } of after) {
      for (const source of sources.get(name) ?? []) {
        if (!includesLightsInOrder(lights, source.lights)) continue;
        if (!copies.has(source.id)) copies.set(source.id, []);
        copies.get(source.id).push({ id, innermostLight: lights[0] });
      }
    }
  };
  const partsIn = (parent, outerLights) => {
    const nodes = elements(parent);
    let previous = [];
    return nodes.flatMap((node, i) => {
      const light = i >= 3 && node.tagName === 'g' && changeOfLight(nodes.slice(i - 3, i + 1), outerLights[0]?.copySuffix ?? '');
      const lights = light ? [light, ...outerLights] : outerLights;
      const suffix = lights[0]?.copySuffix ?? '';
      const parts = partsIn(node, lights);
      const id = node.getAttribute('id');
      if (id && id.endsWith(suffix)) parts.unshift({ id, name: id.slice(0, id.length - suffix.length), lights });
      if (light) link(previous, parts);
      previous = parts;
      return parts;
    });
  };
  partsIn(root, []);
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
