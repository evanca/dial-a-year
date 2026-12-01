// S07 strings. Pin titles,
// teasers and the gap strings are the artifact panel's (src/artifacts/copy.js),
// so a pin and its panel always say the same thing.
export const BOARD_COPY = {
  welcome: (year) => `WELCOME TO ${year}. THE PAST HAS LEFT YOU SOMETHING.`, // TXT_BOARD_01
  boardSuffix: ' board', // TXT_BOARD_02 is `{year} board`; this part is visually hidden
  share: 'SOMEONE ELSE SHOULD SEE THIS.', // TXT_SHARE_PIN
  hangUp: 'Hang up', // BTN_PHONE_01
  stillArriving: 'Still arriving.', // TXT_PIN_LOADING_01
  pins: (year) => `Artifacts from ${year}`,
  // Birthday links: the Operator line in place of TXT_BOARD_01, and the card.
  birthday: "HAPPY BIRTHDAY. THE PAST REMEMBERS YOU… EVEN IF YOU DON'T REMEMBER IT.", // OP_BDAY_01
  birthdayCard: 'MANY UNHAPPY RETURNS', // TXT_BDAY_CARD
  // Gift links: the day card.
  dayCardHeading: 'Around the day you were born', // TXT_BDAY_DAY_01
  dayCardExact: 'on the day you were born', // TXT_BDAY_DAY_02
};

// Decorative words drawn on objects: aria-hidden, they carry no information.
export const DECOR = {
  note: ["DON'T", 'DO IT.'],
  shop: 'CORNER STORE',
  telegram: 'TELEGRAM',
  house: 'PICTURE HOUSE',
  admit: 'ADMIT ONE',
  // Kodachrome, mixtape and printout.
  driveIn: 'DRIVE-IN',
  admitCar: 'ADMIT ONE CAR',
  coupon: 'COUPON',
  beKind: 'BE KIND',
  faxPage: 'P.01',
  order: 'Order summary',
  // The mystery pin's per-skin labels are MYSTERY_DECOR (faces-mystery.js).
};
