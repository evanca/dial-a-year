// The board's half of opening a pin: ask the machine
// (`OPEN` with the topic and `exists`), hand the paper to the artifact panel,
// leave the original at opacity 0 (not visibility: focus must be able to
// return to it at any time), and take it back at the exact spot: scroll
// restored, focus on the title button, the paper shown again the moment the
// flying copy lands on it (the copy ends as the pin, so nothing settles).

// A click on the paper opens it only when no text inside the pin is
// selected and the pointer moved less than 6 px; links and buttons on the
// paper never open it (selection guard).
export function shouldOpen({ target, selection = '', selectionInside = false, moved = 0 }) {
  if (target?.closest?.('a, button')) return false;
  if (String(selection).trim() && selectionInside) return false;
  return moved < 6;
}

// `fallback` takes focus when the pin left the board while it was open (its
// topic failed for good).
export function createHandoff({ panel, send, year, reduced = () => false, scroller = null, fallback = null }) {
  let open = null;

  return {
    get pin() {
      return open;
    },
    // Returns true when the panel opened.
    open(pin) {
      if (open || !pin.opens) return false;
      if (!send({ type: 'OPEN', artifact: pin.topic, exists: true })) return false;
      const scrollTop = scroller?.scrollTop ?? 0;
      const fly = !reduced();
      open = pin;
      panel.open({
        year,
        topic: pin.topic,
        opener: pin.button,
        from: fly ? pin.article : null,
        onClose(landed) {
          open = null;
          if (!pin.li.isConnected) fallback?.focus?.();
          if (scroller) scroller.scrollTop = scrollTop;
          send({ type: 'CLOSE' });
          Promise.resolve(landed).then(() => pin.li.classList.remove('is-away'));
        },
      });
      if (fly) pin.li.classList.add('is-away');
      return true;
    },
    // A year change while open closes the panel; the flight is dropped.
    close() {
      if (open) panel.close();
    },
  };
}
