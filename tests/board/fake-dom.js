// A small DOM stand-in for the board tests, in the style of
// tests/share/fake-dom.js, with what the board needs on top: classes and
// simple selectors (tag, .class, #id, [attr], [attr="v"], descendant, comma
// lists), closest/contains, bubbling events with a target, focus, <dialog>
// open state, SVG elements and recorded Web Animations. Install it with
// installDom(), which sets globalThis.document.
class Text {
  constructor(value) {
    this.value = String(value);
    this.parent = null;
  }
  get textContent() {
    return this.value;
  }
  remove() {
    this.parent?.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }
}

function parseCompound(text) {
  const parts = { tag: null, classes: [], attrs: [] };
  const re = /([a-z0-9-]+)|\.([\w-]+)|#([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/gi;
  for (const m of text.matchAll(re)) {
    if (m[1]) parts.tag = m[1].toUpperCase();
    else if (m[2]) parts.classes.push(m[2]);
    else if (m[3]) parts.attrs.push(['id', m[3]]);
    else parts.attrs.push([m[4], m[5] ?? null]);
  }
  return parts;
}

function matchesCompound(node, { tag, classes, attrs }) {
  if (tag && node.tagName !== tag) return false;
  if (!classes.every((c) => node.classList.contains(c))) return false;
  return attrs.every(([name, value]) => {
    const actual = name === 'open' ? (node.open ? '' : null) : node.getAttribute(name);
    return actual !== null && (value === null || actual === value);
  });
}

function matches(node, selector) {
  return selector.split(',').some((group) => {
    const steps = group.trim().split(/\s+/).map(parseCompound);
    if (!matchesCompound(node, steps.at(-1))) return false;
    let i = steps.length - 2;
    for (let up = node.parent; up && i >= 0; up = up.parent) if (matchesCompound(up, steps[i])) i--;
    return i < 0;
  });
}

class ClassList {
  constructor(node) {
    this.node = node;
  }
  get list() {
    return (this.node.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
  }
  contains(name) {
    return this.list.includes(name);
  }
  add(...names) {
    this.node.setAttribute('class', [...new Set([...this.list, ...names])].join(' '));
  }
  remove(...names) {
    this.node.setAttribute('class', this.list.filter((n) => !names.includes(n)).join(' '));
  }
  toggle(name, force = !this.contains(name)) {
    force ? this.add(name) : this.remove(name);
    return force;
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
    // dataset reflects to data-* attributes, as in a browser.
    const attr = (key) => `data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
    this.dataset = new Proxy({}, {
      get: (_, key) => (typeof key === 'string' ? this.attributes.get(attr(key)) : undefined),
      set: (_, key, value) => (this.attributes.set(attr(key), String(value)), true),
      deleteProperty: (_, key) => this.attributes.delete(attr(key)) || true,
    });
    this.style = { setProperty: (k, v) => (this.style[k] = v) };
    this.classList = new ClassList(this);
    this.open = false;
    this.rect = { left: 0, top: 0, width: 100, height: 100 };
    this.animate = (frames, options) => doc.record(this, frames, options);
  }
  get className() {
    return this.getAttribute('class') ?? '';
  }
  set className(value) {
    this.setAttribute('class', value);
  }
  get id() {
    return this.getAttribute('id') ?? '';
  }
  set id(value) {
    this.setAttribute('id', value);
  }
  get hidden() {
    return this.attributes.has('hidden');
  }
  set hidden(value) {
    value ? this.setAttribute('hidden', '') : this.removeAttribute('hidden');
  }
  get textContent() {
    return this.children.map((c) => c.textContent).join('');
  }
  set textContent(value) {
    this.replaceChildren(String(value));
  }
  get parentElement() {
    return this.parent;
  }
  get firstChild() {
    return this.children[0] ?? null;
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
    const rest = this.children.splice(0);
    this.append(...items);
    this.children.push(...rest);
  }
  replaceChildren(...items) {
    for (const c of this.children) c.parent = null;
    this.children = [];
    this.append(...items);
  }
  replaceWith(node) {
    const siblings = this.parent.children;
    node.parent?.children.splice(node.parent.children.indexOf(node), 1);
    siblings.splice(siblings.indexOf(this), 1, node);
    node.parent = this.parent;
    this.parent = null;
  }
  before(node) {
    node.parent?.children.splice(node.parent.children.indexOf(node), 1);
    const siblings = this.parent.children;
    siblings.splice(siblings.indexOf(this), 0, node);
    node.parent = this.parent;
  }
  remove() {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }
  cloneNode(deep = false) {
    const copy = new Element(this.doc, this.tagName);
    for (const [k, v] of this.attributes) copy.attributes.set(k, v);
    copy.rect = { ...this.rect };
    if (deep) for (const c of this.children) copy.append(c instanceof Element ? c.cloneNode(true) : new Text(c.textContent));
    return copy;
  }
  contains(node) {
    for (let n = node; n; n = n.parent) if (n === this) return true;
    return false;
  }
  get isConnected() {
    return this.doc.body.contains(this);
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }
  hasAttribute(name) {
    return this.attributes.has(name);
  }
  removeAttribute(name) {
    this.attributes.delete(name);
  }
  matches(selector) {
    return matches(this, selector);
  }
  closest(selector) {
    for (let n = this; n instanceof Element; n = n.parent) if (n.matches(selector)) return n;
    return null;
  }
  querySelectorAll(selector) {
    return [...walk(this)].filter((n) => n.matches(selector));
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type) ?? [];
    if (list.includes(fn)) list.splice(list.indexOf(fn), 1);
  }
  dispatch(type, extra = {}) {
    const event = {
      type, target: this, defaultPrevented: false, stopped: false, clientX: 0, clientY: 0, ...extra,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
    };
    for (let node = this; node && !event.stopped; node = node.parent ?? (node === this.doc.body ? this.doc.window : null)) {
      for (const fn of [...(node.listeners.get(type) ?? [])]) fn(event);
    }
    return event;
  }
  click(extra) {
    return this.dispatch('click', extra);
  }
  focus() {
    this.doc.activeElement = this;
  }
  getBoundingClientRect() {
    return { ...this.rect, right: this.rect.left + this.rect.width, bottom: this.rect.top + this.rect.height };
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

// A window that receives bubbled events last (keydown, online).
class FakeWindow {
  constructor() {
    this.listeners = new Map();
    this.timers = [];
    this.navigator = { onLine: true };
    this.innerWidth = 1440;
    this.innerHeight = 900;
    this.selection = '';
    this.selectionNode = null;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type) ?? [];
    if (list.includes(fn)) list.splice(list.indexOf(fn), 1);
  }
  dispatch(type, extra = {}) {
    const event = { type, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn(event);
    return event;
  }
  setTimeout(fn, ms) {
    this.timers.push({ fn, ms });
    return this.timers.length;
  }
  clearTimeout() {}
  runTimers() {
    for (const t of this.timers.splice(0)) t.fn();
  }
  getSelection() {
    const { selection, selectionNode } = this;
    return { toString: () => selection, anchorNode: selectionNode };
  }
}

export function installDom() {
  const doc = {
    running: [],
    activeElement: null,
    createElement(tag) {
      const node = new Element(doc, tag);
      // A 2D context that records what was drawn (the dust canvas).
      if (node.tagName === 'CANVAS') {
        const drawn = (node.drawn = []);
        node.getContext = () => ({ setTransform() {}, clearRect() {}, fillRect: (...r) => drawn.push(r) });
      }
      return node;
    },
    createElementNS: (_ns, tag) => new Element(doc, tag),
    createTextNode: (text) => new Text(text),
    querySelector: (s) => doc.body.querySelector(s),
    record(node, frames, options) {
      const animation = { node, frames, options, onfinish: null, oncancel: null, cancel() {}, finish() { this.onfinish?.(); } };
      doc.running.push(animation);
      return animation;
    },
  };
  doc.body = new Element(doc, 'body');
  doc.window = new FakeWindow();
  doc.window.document = doc;
  globalThis.document = doc;
  globalThis.Node = Element;
  return { doc, win: doc.window };
}

export function* walk(root) {
  for (const child of root.children ?? []) {
    if (child instanceof Element) {
      yield child;
      yield* walk(child);
    }
  }
}

// Controls a keyboard user tabs through, in DOM order.
export const tabStops = (root) => [...walk(root)].filter((n) => (n.tagName === 'BUTTON' || (n.tagName === 'A' && n.hasAttribute('href')))
  && !n.closest('[aria-hidden="true"]') && !n.closest('[hidden]'));
export const nameOf = (n) => n.getAttribute('aria-label') ?? n.textContent;

// Text a screen reader can reach: everything outside aria-hidden subtrees.
export function spokenText(root) {
  if (root.getAttribute?.('aria-hidden') === 'true') return '';
  return (root.children ?? []).map((c) => (c instanceof Element ? spokenText(c) : c.textContent)).join('');
}
