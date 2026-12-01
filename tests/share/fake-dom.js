// A small DOM stand-in for the S08 dialog tests: elements, text, attributes,
// bubbling events, focus, <dialog> open state and, when asked, Web
// Animations whose finish the test triggers. Enough for src/ui/dom.js `el`.
class Text {
  constructor(value) {
    this.value = String(value);
    this.parent = null;
  }
  get textContent() {
    return this.value;
  }
}

class Element {
  constructor(doc, tag) {
    this.doc = doc;
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parent = null;
    this.attributes = new Map();
    this.listeners = new Map();
    this.dataset = {};
    this.style = {};
    this.open = false;
    if (doc.animations) this.animate = (frames, options) => doc.record(this, frames, options);
  }
  get textContent() {
    return this.children.map((c) => c.textContent).join('');
  }
  set textContent(value) {
    this.children = [];
    this.append(String(value));
  }
  get id() {
    return this.attributes.get('id') ?? '';
  }
  set id(value) {
    this.attributes.set('id', value);
  }
  append(...items) {
    for (const item of items) {
      const node = typeof item === 'string' ? new Text(item) : item;
      node.parent?.children.splice(node.parent.children.indexOf(node), 1);
      node.parent = this;
      this.children.push(node);
    }
  }
  prepend(...items) {
    const before = this.children.splice(0);
    this.append(...items);
    this.children.push(...before);
  }
  get parentNode() {
    return this.parent;
  }
  remove() {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }
  get isConnected() {
    let node = this;
    while (node.parent) node = node.parent;
    return node === this.doc.body;
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }
  removeAttribute(name) {
    this.attributes.delete(name);
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  // `init` adds fields such as { key: 'Escape' }.
  dispatch(type, init = {}) {
    const event = {
      ...init, type, target: this, defaultPrevented: false, stopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
    };
    for (let node = this; node && !event.stopped; node = node.parent) {
      for (const fn of node.listeners.get(type) ?? []) fn(event);
    }
    return event;
  }
  click() {
    return this.dispatch('click');
  }
  focus() {
    this.doc.activeElement = this;
  }
  select() {
    this.selected = true;
  }
  setSelectionRange(start, end) {
    this.selection = [start, end];
  }
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }
}

export function createFakeDocument({ animations = false } = {}) {
  const doc = {
    animations,
    running: [],
    activeElement: null,
    createElement: (tag) => new Element(doc, tag),
    record(node, frames, options) {
      const animation = { node, frames, options, onfinish: null, cancel() {}, finish() { this.onfinish?.(); } };
      doc.running.push(animation);
      return animation;
    },
  };
  doc.body = new Element(doc, 'body');
  return doc;
}

// Every element under root, in document order.
export function* walk(root) {
  for (const child of root.children ?? []) {
    if (child instanceof Element) {
      yield child;
      yield* walk(child);
    }
  }
}

export const find = (root, test) => [...walk(root)].find(test);
export const byId = (root, id) => find(root, (n) => n.id === id);
export const button = (root, name) => find(root, (n) => n.tagName === 'BUTTON' && n.textContent === name);
// Whether the node, or an ancestor below `root`, is `hidden`. The root
// itself is what the test asks about, shown or not.
const inHidden = (node, root) => {
  for (let n = node; n && n !== root; n = n.parent) if (n.hidden) return true;
  return false;
};

// Controls a keyboard user tabs through, in DOM order (not in a hidden part).
export const focusables = (root) => [...walk(root)].filter((n) => (n.tagName === 'BUTTON' || n.tagName === 'INPUT') && !inHidden(n, root));

// Text a screen reader can reach: everything outside aria-hidden subtrees
// and hidden parts below the root.
export function spokenText(root) {
  if (root.getAttribute?.('aria-hidden') === 'true') return '';
  return (root.children ?? []).map((c) => (c instanceof Element ? (c.hidden ? '' : spokenText(c)) : c.textContent)).join('');
}
