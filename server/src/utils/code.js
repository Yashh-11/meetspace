import crypto from 'node:crypto';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz'; // no l, o — avoids confusion with 1 and 0

function segment(len = 3) {
  let out = '';
  for (let i = 0; i < len; i += 1) out += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  return out;
}

/** Google-Meet style code: abc-defg-hij */
export function generateMeetingCode() {
  return `${segment(3)}-${segment(4)}-${segment(3)}`;
}

export function isValidMeetingCode(code) {
  return typeof code === 'string' && /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(code);
}

export function normalizeCode(code) {
  return String(code || '').trim().toLowerCase();
}
