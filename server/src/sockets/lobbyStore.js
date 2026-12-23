/**
 * In-memory waiting-room state. A guest is only issued a media token after the
 * host admits them, so admission has to be remembered between the socket event
 * and the HTTP token request.
 */
const pending = new Map(); // code -> Map<socketId, { guestName, socketId, requestedAt }>
const admitted = new Map(); // code -> Map<guestName, admittedAt>

function pendingFor(code) {
  if (!pending.has(code)) pending.set(code, new Map());
  return pending.get(code);
}

function admittedFor(code) {
  if (!admitted.has(code)) admitted.set(code, new Map());
  return admitted.get(code);
}

export function addPending(code, socketId, guestName) {
  pendingFor(code).set(socketId, { socketId, guestName, requestedAt: Date.now() });
}

export function removePending(code, socketId) {
  pendingFor(code).delete(socketId);
}

export function listPending(code) {
  return [...pendingFor(code).values()];
}

export function admitGuest(code, socketId) {
  const entry = pendingFor(code).get(socketId);
  if (!entry) return null;
  pendingFor(code).delete(socketId);
  admittedFor(code).set(entry.guestName.toLowerCase(), Date.now());
  return entry;
}

export function denyGuest(code, socketId) {
  const entry = pendingFor(code).get(socketId);
  if (!entry) return null;
  pendingFor(code).delete(socketId);
  return entry;
}

export function isAdmitted(code, guestName) {
  return admittedFor(code).has(String(guestName || '').toLowerCase());
}

export function revokeAdmission(code, guestName) {
  admittedFor(code).delete(String(guestName || '').toLowerCase());
}

export function clearMeeting(code) {
  pending.delete(code);
  admitted.delete(code);
}
