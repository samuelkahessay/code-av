// Style presets. The same scene, poses, timing and sound can be drawn by a different hand.
//
// A style is one entry with up to four parts.
//   paint    how light.js writes a reference such as lit-clay-m: surface, dye, grade, castShadow, veil
//            and falloff.
//   figure   the body parts cast.js draws: face, skull, hair, grips, shirt and the rest of its table.
//   frame    a painted border that story() puts round every picture. frame: false leaves it off.
//   panel    the accent, ink and border a story's speakers get when the story gives them none.
// Whatever a style leaves out, also a single haircut or grip, is drawn as in toy, the default, which is the drawing in
// light.js and cast.js itself. The presets live in src/styles/.
import { gondar } from './styles/gondar.js';
import { ligne } from './styles/ligne.js';

// Read on demand, because these modules refer to each other while they load.
export const styles = {
  toy: {},
  get gondar() {
    return gondar;
  },
  get ligne() {
    return ligne;
  },
};

// CODE_AV_STYLE names the style of any art that does not name its own, so a script can change hands without an edit.
let drawing = process.env.CODE_AV_STYLE || 'toy';
export const styleName = () => drawing;
export function styleOf(name = drawing) {
  if (!Object.hasOwn(styles, name)) throw Error('Unknown style ' + name + '. Use ' + Object.keys(styles).join(', '));
  return styles[name];
}

// Draws in a style. story() and scene() call this, so a figure needs no style of its own.
export function within(name, draw) {
  styleOf(name);
  const before = drawing;
  drawing = name;
  try {
    return draw();
  } finally {
    drawing = before;
  }
}
