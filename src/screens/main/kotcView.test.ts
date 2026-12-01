import type {KotcSession} from '../../services/kotc';
import {
  crownContenders,
  findMySession,
  findSpot,
  formatCountdown,
  hasCountdown,
  gamePlayers,
  hereLine,
  kotcResultStage,
  mainAction,
  myOpponent,
  nextDeadline,
  pickSession,
  playersAhead,
  queueRowStatus,
  sessionLine,
  showRotationNotice,
} from './kotcView';

const NOW = new Date('2026-11-24T19:00:00Z');
const inSeconds = (s: number) => new Date(NOW.getTime() + s * 1000).toISOString();

const player = (id: string, realName: string, elo = 1500) => ({
  userId: id,
  username: id,
  realName,
  elo,
});

/** The IMA run from Figma, with "me" third in line. */
function imaRun(overrides: Partial<KotcSession> = {}): KotcSession {
  return {
    id: 12,
    courtId: 6,
    number: 1,
    hostId: 'jb',
    hostUsername: 'jbrunson',
    ranked: true,
    startedAt: NOW.toISOString(),
    king: {...player('jb', 'Jalen Brunson', 1718), streak: 4},
    onCourt: [player('lbj', 'LeBron James', 1588)],
    queue: [
      {...player('nk', 'Noah Kim'), hereDeadline: null},
      {...player('tp', 'Theo Park'), hereDeadline: null},
      {...player('me', 'Reed Dolese'), hereDeadline: null},
    ],
    pendingResult: null,
    lastEvent: null,
    ...overrides,
  };
}

describe('findSpot / findMySession', () => {
  it('finds the King, the player on court, and a place in line', () => {
    const run = imaRun();
    expect(findSpot(run, 'jb')).toEqual({role: 'king'});
    expect(findSpot(run, 'lbj')).toEqual({role: 'onCourt'});
    expect(findSpot(run, 'me')).toMatchObject({role: 'queue', index: 2});
    expect(findSpot(run, 'stranger')).toBeNull();
    expect(findSpot(run, null)).toBeNull();
  });

  it('finds the one session the player is in', () => {
    const other = imaRun({id: 13, number: 2, queue: []});
    expect(findMySession([other, imaRun()], 'me')?.id).toBe(12);
    expect(findMySession([other], 'me')).toBeNull();
  });
});

describe('pickSession', () => {
  const one = imaRun();
  const two = imaRun({id: 13, number: 2, queue: []});

  it('prefers the picked session, then my own, then the first', () => {
    expect(pickSession([two, one], 13, 'me')?.id).toBe(13);
    expect(pickSession([two, one], null, 'me')?.id).toBe(12);
    expect(pickSession([two, one], 99, 'stranger')?.id).toBe(13);
    expect(pickSession([], null, 'me')).toBeNull();
  });
});

describe('queue rows', () => {
  it('counts the challenger on court as ahead of you', () => {
    // LeBron, Noah, Theo.
    expect(playersAhead(imaRun(), 2)).toBe(3);
  });

  it('labels each row like Figma', () => {
    const run = imaRun();
    expect(queueRowStatus(run, 0, 'me', NOW)).toBe('NEXT UP');
    expect(queueRowStatus(run, 1, 'me', NOW)).toBe('IN THE QUEUE');
    expect(queueRowStatus(run, 2, 'me', NOW)).toBe('YOU · 3 PLAYERS AHEAD');
  });

  it('says one player, and next up, for you', () => {
    const run = imaRun({onCourt: [], queue: [imaRun().queue[0], imaRun().queue[2]]});
    expect(queueRowStatus(run, 1, 'me', NOW)).toBe('YOU · 1 PLAYER AHEAD');
    const front = imaRun({onCourt: [], queue: [imaRun().queue[2]]});
    expect(queueRowStatus(front, 0, 'me', NOW)).toBe('YOU · NEXT UP');
  });

  it('counts down while a spot is open', () => {
    const run = imaRun({
      onCourt: [],
      queue: [
        {...player('me', 'Reed Dolese'), hereDeadline: inSeconds(102)},
        {...player('nk', 'Noah Kim'), hereDeadline: inSeconds(30)},
      ],
    });
    expect(queueRowStatus(run, 0, 'me', NOW)).toBe('YOU · TAP I’M HERE · 1:42');
    expect(queueRowStatus(run, 1, 'me', NOW)).toBe('SPOT OPEN · 0:30');
  });
});

describe('formatCountdown', () => {
  it.each([
    [120000, '2:00'],
    [61000, '1:01'],
    [9500, '0:10'],
    [0, '0:00'],
    [-5000, '0:00'],
  ])('%d ms → %s', (ms, text) => {
    expect(formatCountdown(ms)).toBe(text);
  });
});

describe('mainAction', () => {
  it('offers to start when nothing is running', () => {
    expect(mainAction([], null, 'me', NOW)).toMatchObject({
      kind: 'start',
      label: 'START KING OF THE COURT',
    });
  });

  it('offers to join a run you are not in', () => {
    const run = imaRun({queue: []});
    expect(mainAction([run], run, 'me', NOW)).toMatchObject({
      kind: 'join',
      label: 'JOIN QUEUE',
      sessionId: 12,
      hint: 'Ranked · Elo moves after every confirmed game',
    });
    const casual = imaRun({queue: [], ranked: false});
    expect(mainAction([casual], casual, 'me', NOW).hint).toBe('Casual · no Elo');
  });

  it('warns that joining moves you out of your other run', () => {
    const mine = imaRun();
    const other = imaRun({id: 13, number: 2, queue: []});
    expect(mainAction([mine, other], other, 'me', NOW)).toMatchObject({
      kind: 'join',
      sessionId: 13,
      hint: 'Joining moves you out of Session 1.',
    });
  });

  it('shows I’M HERE with the time left when your spot is open', () => {
    const run = imaRun({
      onCourt: [],
      queue: [{...player('me', 'Reed Dolese'), hereDeadline: inSeconds(75)}],
    });
    expect(mainAction([run], run, 'me', NOW)).toMatchObject({
      kind: 'here',
      label: 'I’M HERE · 1:15',
    });
  });

  it('lets you leave the line, or the court and the crown while nobody is playing', () => {
    const run = imaRun();
    expect(mainAction([run], run, 'me', NOW)).toMatchObject({kind: 'leave', label: 'LEAVE QUEUE'});
    const kingAlone = imaRun({onCourt: []});
    expect(mainAction([kingAlone], kingAlone, 'jb', NOW)).toMatchObject({
      kind: 'leave',
      label: 'LEAVE RUN',
      hint: 'Leaving gives up the crown. The next two play for it.',
    });
    // Vacant crown, one player on court waiting for the second.
    const waiting = imaRun({king: null});
    expect(mainAction([waiting], waiting, 'lbj', NOW)).toMatchObject({kind: 'leave', label: 'LEAVE RUN'});
  });

  it('asks either player in the game to report, then each to wait or confirm', () => {
    const run = imaRun();
    for (const id of ['jb', 'lbj']) {
      expect(mainAction([run], run, id, NOW)).toMatchObject({
        kind: 'result',
        label: 'GAME FINISHED — REPORT RESULT',
        sessionId: 12,
      });
    }
    const reported = imaRun({
      pendingResult: {gameId: 345, reportedBy: 'jb', winnerId: 'jb', confirmBy: inSeconds(272)},
    });
    expect(mainAction([reported], reported, 'jb', NOW)).toMatchObject({
      kind: 'result',
      label: 'RESULT SENT · WAITING',
      hint: 'Auto-confirms in 4:32 if your opponent doesn’t answer.',
    });
    expect(mainAction([reported], reported, 'lbj', NOW)).toMatchObject({
      kind: 'result',
      label: 'CONFIRM RESULT',
    });
    // Players in line still just see their place.
    expect(mainAction([reported], reported, 'me', NOW).kind).toBe('leave');
  });
});

describe('deadlines', () => {
  it('finds the earliest "I’m here" or auto-confirm time', () => {
    const run = imaRun({
      queue: [{...player('nk', 'Noah Kim'), hereDeadline: inSeconds(90)}],
      pendingResult: {gameId: 1, reportedBy: 'jb', winnerId: 'jb', confirmBy: inSeconds(40)},
    });
    expect(nextDeadline([imaRun(), run])).toBe(NOW.getTime() + 40000);
    expect(nextDeadline([imaRun()])).toBeNull();
    expect(hasCountdown([run])).toBe(true);
    expect(hasCountdown([imaRun()])).toBe(false);
  });
});

describe('notices and lines', () => {
  it('shows the dispute notice for 2 minutes only', () => {
    const disputed = (secondsAgo: number) =>
      imaRun({lastEvent: {kind: 'disputed', at: inSeconds(-secondsAgo)}});
    expect(showRotationNotice(disputed(30), NOW)).toBe(true);
    expect(showRotationNotice(disputed(121), NOW)).toBe(false);
    expect(showRotationNotice(imaRun({lastEvent: {kind: 'missed_here', at: inSeconds(-5)}}), NOW)).toBe(
      false,
    );
    expect(showRotationNotice(imaRun(), NOW)).toBe(false);
  });

  it('names the players for a vacant crown: on court first, then whoever was called', () => {
    const vacant = imaRun({
      king: null,
      onCourt: [player('tp', 'Theo Park')],
      queue: [
        {...player('ds', 'Dev Shah'), hereDeadline: inSeconds(100)},
        {...player('nk', 'Noah Kim'), hereDeadline: null},
      ],
    });
    expect(crownContenders(vacant)).toEqual(['Theo Park', 'Dev Shah']);
  });

  it('describes the session and the court', () => {
    expect(sessionLine(imaRun())).toBe('SESSION 1 · HOST @jbrunson · RANKED');
    expect(sessionLine(imaRun({hostUsername: null, ranked: false}))).toBe('SESSION 1 · CASUAL');
    expect(hereLine(13, 'UW access required')).toBe('13 players here · UW access required');
    expect(hereLine(1, null)).toBe('1 player here');
  });
});

describe('the game on court', () => {
  it('is the King and the challenger, or the two players for a vacant crown', () => {
    expect(gamePlayers(imaRun())?.map((p) => p.userId)).toEqual(['jb', 'lbj']);
    const vacant = imaRun({king: null, onCourt: [player('tp', 'Theo Park'), player('nk', 'Noah Kim')]});
    expect(gamePlayers(vacant)?.map((p) => p.userId)).toEqual(['tp', 'nk']);
    expect(gamePlayers(imaRun({onCourt: []}))).toBeNull();
    expect(gamePlayers(imaRun({king: null}))).toBeNull();
  });

  it('names my opponent only while I play', () => {
    expect(myOpponent(imaRun(), 'jb')?.userId).toBe('lbj');
    expect(myOpponent(imaRun(), 'lbj')?.userId).toBe('jb');
    expect(myOpponent(imaRun(), 'me')).toBeNull();
    expect(myOpponent(imaRun(), null)).toBeNull();
  });
});

describe('kotcResultStage', () => {
  const pending = {gameId: 345, reportedBy: 'jb', winnerId: 'jb', confirmBy: inSeconds(300)};

  it('report, then waiting for the reporter and confirm for the other player', () => {
    expect(kotcResultStage(imaRun(), 'lbj', null)).toMatchObject({kind: 'report'});
    const reported = imaRun({pendingResult: pending});
    expect(kotcResultStage(reported, 'jb', null)).toMatchObject({kind: 'waiting', opponent: {userId: 'lbj'}});
    expect(kotcResultStage(reported, 'lbj', 345)).toMatchObject({kind: 'confirm', opponent: {userId: 'jb'}});
  });

  it('is settled once the followed game leaves the session, even if the run ended', () => {
    expect(kotcResultStage(imaRun(), 'jb', 345)).toEqual({kind: 'settled', gameId: 345});
    expect(kotcResultStage(null, 'jb', 345)).toEqual({kind: 'settled', gameId: 345});
  });

  it('is none for a player who is not in the game', () => {
    expect(kotcResultStage(imaRun(), 'me', null)).toEqual({kind: 'none'});
    expect(kotcResultStage(null, 'me', null)).toEqual({kind: 'none'});
  });
});
