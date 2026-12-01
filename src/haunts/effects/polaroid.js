// 7. The doorway, seen in a polaroid. One polaroid on the desk
// briefly shows this room photographed from the doorway, with a dark figure
// where the player stands. It swaps under one soft lamp dip and back under
// the next. A light change only: one dip each way, never a flicker.

// One dip: down and up again, the photo swapping at its lowest.
const DIP = 300;
const HOLD = 6000;
// The S01 filament dip at 50%: the lamp loses at most 10%.
export const DIP_DEPTH = 0.1;
const CLICK = 'horror/phone_ominous_click';

const tri = (t) => 1 - Math.abs(2 * Math.min(1, Math.max(0, t)) - 1);

export const polaroid = {
  id: 'polaroid',
  trigger: 'idle',
  states: ['PHONE_READY'],
  // High tier only; the scene also needs the photo ≥ 60 px wide on screen.
  tiers: ['high'],
  plan() {
    return { duration: DIP + HOLD + DIP, peak: DIP + HOLD / 2, cues: [{ at: DIP / 2, id: CLICK }] };
  },
  // swapped: the doorway photo shows; lamp: the lamp's strength multiplier.
  // An interrupt (level falling 1 → 0) is one more dip that swaps back.
  pose(t, plan, level = 1) {
    const back = DIP + HOLD;
    let swapped = t >= DIP / 2 && t < back + DIP / 2;
    let dip = t < DIP ? tri(t / DIP) : t >= back ? tri((t - back) / DIP) : 0;
    if (level < 1) {
      swapped = swapped && level > 0.5;
      dip = Math.max(dip, tri(1 - level));
    }
    return { swapped, lamp: 1 - DIP_DEPTH * dip };
  },
};
