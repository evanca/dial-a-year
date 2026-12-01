// Review panel (`?reactions`): plays every reaction on demand, so design
// review can see the ones whose scenes are not built yet (call, stretch,
// slam, lights out). Not part of the experience.
const LABELS = {
  tooShort: 'Too few digits',
  tooOld: 'Before 1940',
  current: '2026',
  future: '2027+',
  valid: 'Valid year',
  call: 'Call: receiver lifts',
  stretch: 'Chosen: room stretches',
  slam: 'Wrong number: slam',
  lightsOut: 'Exit: lights out',
};

export function setupReactionPanel({ reactions, intensity }) {
  const panel = document.createElement('section');
  panel.className = 'reaction-panel';
  panel.setAttribute('aria-label', 'Reaction review');
  const eyebrow = document.createElement('p');
  eyebrow.className = 'eyebrow';
  eyebrow.textContent = 'Reactions (review)';
  panel.append(eyebrow);

  for (const [key, label] of Object.entries(LABELS)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip';
    button.textContent = label;
    button.addEventListener('click', () => reactions.play(reactions.REACTIONS[key]));
    panel.append(button);
  }

  const settle = document.createElement('button');
  settle.type = 'button';
  settle.className = 'chip';
  settle.textContent = 'Interrupt: settle';
  settle.addEventListener('click', () => reactions.settle());

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'chip';
  reset.textContent = 'Reset room';
  reset.addEventListener('click', () => reactions.reset());

  const gentle = document.createElement('label');
  gentle.className = 'reaction-toggle';
  const gentleBox = document.createElement('input');
  gentleBox.type = 'checkbox';
  gentleBox.checked = intensity.value === 'gentle';
  gentleBox.addEventListener('change', (e) => {
    intensity.value = e.target.checked ? 'gentle' : 'normal';
  });
  gentle.append(gentleBox, ' Gentle intensity');

  panel.append(settle, reset, gentle);
  document.body.append(panel);

  // For scripted screenshots: window.__previewReaction('future', 400)
  // (the strike's peak).
  window.__previewReaction = (key, ms) => reactions.preview(reactions.REACTIONS[key], ms);
}
