// Where the pins sit on the wide board, by how many there
// are, so a year with fewer topics is still a composed board with no empty
// slot. Each seat is the paper's top-left corner in board percentages; the
// pins take the seats in reading order (SLOTS), so the first seat is the big
// one for the record. Each pin keeps its own size (layout.css), and every
// seat has room for the largest paper but the record's at its nominal
// height; a paper whose content makes it taller is lifted by fit.js. The tall and phone
// layouts flow in a grid and ignore the seats.
//
// Seven is the composed board from the mock; six, five and four close up
// around the year card and the envelope; fewer use the first seats of four.
export const SEATS = {
  7: [[23, 8], [3, 68], [50, 5], [65, 6], [23, 54], [42, 53], [63, 58]],
  6: [[23, 8], [3, 60], [50, 6], [68, 8], [28, 57], [50, 55]],
  5: [[24, 10], [4, 58], [56, 8], [62, 46], [36, 58]],
  4: [[25, 10], [5, 56], [55, 12], [50, 56]],
};

export function seatsFor(count) {
  return SEATS[count] ?? SEATS[4].slice(0, Math.max(0, count));
}

// Seats above this --y are the top row. A top-row pin is drawn over the
// bottom row (layout.css), so a bottom paper that fit.js lifts tucks under
// the title tape hanging above it instead of hiding it.
export const TOP_ROW = 40;
export const rowOf = (seatY) => (seatY < TOP_ROW ? 'top' : 'bottom');

// Places `lis` (the pins on the board, in order) through CSS custom
// properties that only the wide layout reads. The seat's --y is kept in
// data-seat-x and data-seat-y: fit.js moves a paper that would cross the
// frame from there.
export function placePins(lis) {
  const seats = seatsFor(lis.length);
  lis.forEach((li, i) => {
    li.style.setProperty('--x', String(seats[i][0]));
    li.style.setProperty('--y', String(seats[i][1]));
    li.dataset.seatX = String(seats[i][0]);
    li.dataset.seatY = String(seats[i][1]);
    li.dataset.row = rowOf(seats[i][1]);
  });
  return seats;
}
