// Objects are built as plain trees, [tag, props, ...children], so every
// renderer is pure and unit-tested without a browser; mount() turns a tree
// into DOM. Strings become text nodes and props become attributes, so data
// can never become markup. 'svg:' tags are SVG; `vars` sets CSS
// custom properties; an existing Node (a button with listeners) passes through.
const SVG_NS = 'http://www.w3.org/2000/svg';

export function mount(tree) {
  if (tree == null || tree === false) return null;
  if (typeof tree === 'string' || typeof tree === 'number') return document.createTextNode(String(tree));
  if (globalThis.Node && tree instanceof Node) return tree;
  const [tag, props = {}, ...children] = tree;
  const node = tag.startsWith('svg:') ? document.createElementNS(SVG_NS, tag.slice(4)) : document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'vars') for (const [name, v] of Object.entries(value)) node.style.setProperty(name, v);
    else node.setAttribute(key === 'className' ? 'class' : key, value === true ? '' : String(value));
  }
  appendAll(node, children);
  return node;
}

// A child is a tree (its first item is a tag), a node, a string, or a list
// of those (from .map); lists are walked, trees are mounted.
const isTree = (item) => Array.isArray(item) && typeof item[0] === 'string';

function appendAll(node, items) {
  for (const item of items) {
    if (Array.isArray(item) && !isTree(item)) appendAll(node, item);
    else {
      const built = mount(item);
      if (built) node.append(built);
    }
  }
}

// Test and audit helpers. textOf: every string a tree shows, in order
// (decorative aria-hidden words included: they are still on screen).
export function textOf(tree) {
  if (tree == null || tree === false) return '';
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree);
  if (!Array.isArray(tree)) return '';
  const children = isTree(tree) ? tree.slice(2) : tree;
  return children.map(textOf).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

export function findAll(tree, test, out = []) {
  if (!Array.isArray(tree)) return out;
  if (isTree(tree) && test(tree)) out.push(tree);
  for (const child of isTree(tree) ? tree.slice(2) : tree) findAll(child, test, out);
  return out;
}

export const byClass = (name) => ([, props]) => (props?.className ?? '').split(' ').includes(name);
