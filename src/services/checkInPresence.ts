/**
 * When the app becomes active, read the location and close an open visit
 * that has left the 150 m radius.
 *
 * `checkPresence` is the one attempt. A second caller waits on the same
 * promise instead of reading GPS again.
 *
 * `stay` means the visit is still open, or there wasn't one. `check_out`
 * means this attempt closed it. `ask` means the reading failed and the
 * visit is still open. The still-here sheet waits on `ask`: I'M STILL HERE
 * calls `confirmStillHere(id, true)`, and CHECK OUT — or leaving the app
 * while that sheet is up — calls `confirmStillHere(id, false)`. The sheet
 * has no other dismiss. After `check_out`, the checked-in court screen
 * refreshes `getMyCheckIn` if CHECK-IN REQUIRED should show on that same
 * resume. A failed request leaves the visit as it was.
 *
 * The coordinate is not stored.
 */
import {AppState} from 'react-native';

import {checkOutIfAway, getMyCheckIn, resumeAction, type ResumeAction} from './checkIns';
import {getCourt} from './courts';
import {getCheckInLocation} from './location';

export interface PresenceResult {
  action: ResumeAction;
  /** The visit this attempt looked at. Null when there was no open visit. */
  checkInId: number | null;
}

let inflight: Promise<PresenceResult> | null = null;
let started = false;

/** The in-flight resume check, or a new one. */
export function checkPresence(): Promise<PresenceResult> {
  if (inflight) {
    return inflight;
  }
  inflight = resolvePresence().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function resolvePresence(): Promise<PresenceResult> {
  const visit = await getMyCheckIn();
  if (!visit) {
    return {action: 'stay', checkInId: null};
  }

  const court = await getCourt(visit.courtId);
  const reading = await getCheckInLocation({
    latitude: court.latitude,
    longitude: court.longitude,
  });
  if (!reading.ok) {
    return {action: resumeAction(reading, null), checkInId: visit.id};
  }

  const status = await checkOutIfAway(reading.coords.latitude, reading.coords.longitude);
  return {action: resumeAction(reading, status), checkInId: visit.id};
}

function onActive(): void {
  void checkPresence().catch(() => {
    // Offline or a server error: the visit stays as it was.
  });
}

/** Starts the resume check. A second call does nothing. */
export function startCheckInPresence(): void {
  if (started) {
    return;
  }
  started = true;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      onActive();
    }
  });
  if (AppState.currentState === 'active') {
    onActive();
  }
}
