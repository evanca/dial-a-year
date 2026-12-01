// S08 strings. The dialogs split some
// sentences into parts to lay them out; the parts always join back into
// these sentences, which tests check.
import { FIRST_YEAR, LAST_YEAR } from '../dial/year.js';

export const COPY = {
  invite: (year) => `Someone has opened a door to ${year} for you.`,
  inviteLead: 'Someone has opened a door to',
  inviteTail: 'for you.',
  inviteAsk: 'Will you enter?',
  enter: (year) => `Enter ${year}`,
  enterWord: 'Enter',
  explore: 'Explore the Room First',
  badLink: 'This number cannot be reached.',
  badLinkHelp: `Dial a year between ${FIRST_YEAR} and ${LAST_YEAR}.`,
  badLinkLead: 'Dial a year between',
  range: [FIRST_YEAR, LAST_YEAR],
  enterRoom: 'Enter the Room',
  shareTitle: (year) => `Invite someone to ${year}`,
  shareLead: 'Invite someone to',
  shareBody: "They may not believe what you've found.",
  copyLink: 'Copy Invitation Link',
  shareNative: 'Share…',
  copied: 'Invitation link copied.',
  copyFailed: 'Unable to copy. Select and copy the link.',
  close: 'Close',
  linkLabel: 'Invitation link',
  // Birthday links.
  inviteBirthday: (name) => (name ? `${name}… someone dialed the year you were born.` : 'Someone dialed the year you were born.'), // TXT_INVITE_BDAY_01, _02
  birthday: 'Birthday', // BTN_SHARE_BDAY
  nameLabel: 'Their name (optional)', // LBL_SHARE_NAME
  messageLabel: 'A message (optional)', // LBL_SHARE_MSG
  noMessage: 'No message', // OPT_SHARE_MSG_NONE
  privacy: 'The name is in the link. Anyone with the link can see it.', // TXT_SHARE_PRIVACY
  // Gift a birth year.
  giftTitle: 'Gift a birth year', // TXT_ENTRY_05
  giftDateLabel: 'Birth date', // TXT_ENTRY_06
  giftDateEmpty: 'Enter a birth date between 1940 and 2025.', // TXT_ENTRY_07
  giftDateUnreal: 'That date is not on the calendar. Use a year from 1940 to 2025.', // TXT_ENTRY_08
  giftDateRange: 'The year must be from 1940 to 2025.', // TXT_ENTRY_09
  giftPrivacy: 'Their name and birth date are in the link. Anyone with the link can see them.', // TXT_ENTRY_10
  previewOpen: 'Preview Invitation', // BTN_ENTRY_04
  previewClose: 'Close Preview', // BTN_ENTRY_05
  giftPreviewLabel: 'How the invitation will look', // TXT_ENTRY_11
};

// Words drawn on the objects. They carry no information and are aria-hidden.
export const DECOR = {
  greetings: 'Greetings from',
  wish: 'Wish you were here.',
  intercept: 'Intercept',
  notInService: 'Not in service',
};
