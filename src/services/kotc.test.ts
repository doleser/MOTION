/**
 * services/kotc.ts against the database functions: RPC names and arguments
 * from docs/kotc-api.md, JSON → types, and the error messages in section 9.
 */
import {
  confirmHere,
  getCourtSessions,
  joinSession,
  leaveSession,
  reportKotcResult,
  startSession,
  subscribeToCourtSessions,
  type KotcSessionJson,
} from './kotc';
import {supabase} from './supabase';

jest.mock('./supabase', () => ({
  supabase: {rpc: jest.fn(), channel: jest.fn(), removeChannel: jest.fn()},
}));

const rpc = supabase.rpc as jest.Mock;

const sessionJson: KotcSessionJson = {
  session_id: 12,
  court_id: 6,
  session_number: 1,
  host_id: 'u-jb',
  host_username: 'jbrunson',
  ranked: true,
  started_at: '2026-11-24T19:02:11Z',
  king: {user_id: 'u-jb', username: 'jbrunson', real_name: 'Jalen Brunson', elo: 1718, streak: 4},
  on_court: [{user_id: 'u-lbj', username: 'kingjames', real_name: 'LeBron James', elo: 1588}],
  queue: [
    {user_id: 'u-nk', username: 'noahk', real_name: 'Noah Kim', elo: 1506, here_deadline: null},
    {user_id: 'u-tp', username: 'theop', real_name: null, elo: 1462, here_deadline: '2026-11-24T19:10:00Z'},
  ],
  pending_result: {
    game_id: 345,
    reported_by: 'u-jb',
    winner_id: 'u-jb',
    confirm_by: '2026-11-24T19:20:00Z',
  },
  last_event: {kind: 'disputed', at: '2026-11-24T19:15:00Z'},
};

beforeEach(() => {
  rpc.mockReset();
});

describe('getCourtSessions', () => {
  it('calls get_court_sessions and turns the JSON into sessions', async () => {
    rpc.mockResolvedValue({data: [sessionJson], error: null});

    const [session] = await getCourtSessions(6);

    expect(rpc).toHaveBeenCalledWith('get_court_sessions', {p_court_id: 6});
    expect(session).toEqual({
      id: 12,
      courtId: 6,
      number: 1,
      hostId: 'u-jb',
      hostUsername: 'jbrunson',
      ranked: true,
      startedAt: '2026-11-24T19:02:11Z',
      king: {userId: 'u-jb', username: 'jbrunson', realName: 'Jalen Brunson', elo: 1718, streak: 4},
      onCourt: [{userId: 'u-lbj', username: 'kingjames', realName: 'LeBron James', elo: 1588}],
      queue: [
        {userId: 'u-nk', username: 'noahk', realName: 'Noah Kim', elo: 1506, hereDeadline: null},
        // No real name: falls back to the username.
        {userId: 'u-tp', username: 'theop', realName: 'theop', elo: 1462, hereDeadline: '2026-11-24T19:10:00Z'},
      ],
      pendingResult: {
        gameId: 345,
        reportedBy: 'u-jb',
        winnerId: 'u-jb',
        confirmBy: '2026-11-24T19:20:00Z',
      },
      lastEvent: {kind: 'disputed', at: '2026-11-24T19:15:00Z'},
    });
  });

  it('reads a vacant crown and an empty answer', async () => {
    rpc.mockResolvedValue({
      data: [{...sessionJson, king: null, pending_result: null, last_event: null}],
      error: null,
    });
    const [session] = await getCourtSessions(6);
    expect(session.king).toBeNull();
    expect(session.pendingResult).toBeNull();

    rpc.mockResolvedValue({data: [], error: null});
    await expect(getCourtSessions(6)).resolves.toEqual([]);
    rpc.mockResolvedValue({data: null, error: null});
    await expect(getCourtSessions(6)).resolves.toEqual([]);
  });
});

describe('writes', () => {
  it('sends the arguments from the contract', async () => {
    rpc.mockResolvedValue({data: 77, error: null});
    await expect(startSession(6, false)).resolves.toBe(77);
    expect(rpc).toHaveBeenLastCalledWith('start_kotc_session', {p_court_id: 6, p_ranked: false});

    rpc.mockResolvedValue({data: null, error: null});
    await joinSession(12);
    expect(rpc).toHaveBeenLastCalledWith('join_kotc_session', {p_session_id: 12});
    await leaveSession(12);
    expect(rpc).toHaveBeenLastCalledWith('leave_kotc_session', {p_session_id: 12});
    await confirmHere(12);
    expect(rpc).toHaveBeenLastCalledWith('confirm_kotc_here', {p_session_id: 12});

    rpc.mockResolvedValue({data: 345, error: null});
    await expect(reportKotcResult(12, 'u-jb')).resolves.toBe(345);
    expect(rpc).toHaveBeenLastCalledWith('report_kotc_result', {
      p_session_id: 12,
      p_winner_id: 'u-jb',
    });
  });

  it.each([
    ['42501', 'Not signed in.', 'not_signed_in'],
    ['22023', 'Not checked in.', 'not_checked_in'],
    ['22023', 'Court is not available.', 'court_unavailable'],
    ['22023', 'Session not found.', 'kotc_session_not_found'],
    ['22023', 'Ranked play is paused.', 'kotc_ranked_paused'],
    ['22023', 'Not in session.', 'kotc_not_in_session'],
    ['22023', 'Not up next.', 'kotc_not_up_next'],
    ['22023', 'Not playing.', 'kotc_not_playing'],
    ['22023', 'Winner must be playing.', 'kotc_winner_not_playing'],
    ['22023', 'Result already reported.', 'kotc_result_already_reported'],
  ])('maps %s "%s" to %s', async (code, message, expected) => {
    rpc.mockResolvedValue({data: null, error: {code, message, name: 'PostgrestError'}});
    await expect(joinSession(12)).rejects.toMatchObject({code: expected});
  });

  it('leaves an unknown database error as is', async () => {
    const failure = {code: '23505', message: 'duplicate key', name: 'PostgrestError'};
    rpc.mockResolvedValue({data: null, error: failure});
    await expect(startSession(6, true)).rejects.toBe(failure);
  });
});

describe('subscribeToCourtSessions', () => {
  it('listens privately on kotc:<courtId> and stops cleanly', () => {
    const handlers: Record<string, () => void> = {};
    interface FakeChannel {
      on: jest.Mock;
      subscribe: jest.Mock;
    }
    const channel: FakeChannel = {
      on: jest.fn((_type: string, {event}: {event: string}, handler: () => void): FakeChannel => {
        handlers[event] = handler;
        return channel;
      }),
      subscribe: jest.fn((): FakeChannel => channel),
    };
    (supabase.channel as jest.Mock).mockReturnValue(channel);
    const onChange = jest.fn();

    const stop = subscribeToCourtSessions(6, onChange);
    expect(supabase.channel).toHaveBeenCalledWith('kotc:6', {config: {private: true}});
    handlers.changed();
    expect(onChange).toHaveBeenCalledTimes(1);

    stop();
    expect(supabase.removeChannel).toHaveBeenCalledWith(channel);
  });
});
