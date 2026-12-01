import {getPlayerProfile, searchPlayers} from './players';
import {getPlayerRecord} from './records';
import {supabase} from './supabase';

jest.mock('./supabase', () => ({
  supabase: {rpc: jest.fn(), auth: {getSession: jest.fn()}},
}));
jest.mock('./records', () => ({getPlayerRecord: jest.fn()}));

const rpc = supabase.rpc as jest.Mock;
const getSession = supabase.auth.getSession as jest.Mock;
const getRecord = getPlayerRecord as jest.Mock;

const row = {
  user_id: '22222222-2222-2222-2222-222222222222',
  real_name: 'Johanna Lee',
  username: 'johanna',
  elo: 1462,
};

const player = {
  userId: '22222222-2222-2222-2222-222222222222',
  realName: 'Johanna Lee',
  username: 'johanna',
  elo: 1462,
};

describe('searchPlayers', () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it('searches a one-letter prefix and maps the rows', async () => {
    rpc.mockResolvedValue({data: [row], error: null});

    await expect(searchPlayers('j')).resolves.toEqual([player]);
    expect(rpc).toHaveBeenCalledWith('search_players', {p_query: 'j'});
  });

  it('sends a trimmed, lowercase query', async () => {
    rpc.mockResolvedValue({data: [row], error: null});

    await expect(searchPlayers('  JoH  ')).resolves.toEqual([player]);
    expect(rpc).toHaveBeenCalledWith('search_players', {p_query: 'joh'});
  });

  it('returns no rows without calling the server for an empty or invalid query', async () => {
    await expect(searchPlayers('')).resolves.toEqual([]);
    await expect(searchPlayers('@noahk')).resolves.toEqual([]);
    await expect(searchPlayers('noah k')).resolves.toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('maps "Not signed in." to not_signed_in', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: {code: '42501', message: 'Not signed in.'},
    });

    await expect(searchPlayers('j')).rejects.toMatchObject({
      code: 'not_signed_in',
      message: 'Not signed in.',
    });
  });

  it('leaves any other database error as is', async () => {
    const failure = {code: '08006', message: 'connection failure'};
    rpc.mockResolvedValue({data: null, error: failure});

    await expect(searchPlayers('j')).rejects.toBe(failure);
  });
});

describe('getPlayerProfile', () => {
  const userId = '22222222-2222-2222-2222-222222222222';
  const record = {wins: 3, losses: 1, streak: {result: 'W', count: 2}, recentResults: ['L', 'W', 'W']};
  const profileRow = {
    user_id: userId,
    real_name: 'Johanna Lee',
    username: 'johanna',
    elo: 1462,
    open_to_challenges: false,
  };

  beforeEach(() => {
    rpc.mockReset();
    getRecord.mockReset().mockResolvedValue(record);
    getSession.mockReset().mockResolvedValue({data: {session: {user: {id: 'me'}}}});
  });

  it('calls player_profile and reads the record', async () => {
    rpc.mockResolvedValue({data: [profileRow], error: null});

    await expect(getPlayerProfile(userId)).resolves.toEqual({
      userId,
      realName: 'Johanna Lee',
      username: 'johanna',
      elo: 1462,
      openToChallenges: false,
      record,
    });
    expect(rpc).toHaveBeenCalledWith('player_profile', {p_user_id: userId});
    expect(getRecord).toHaveBeenCalledWith(userId);
  });

  it('says player_not_found when the database refuses the profile', async () => {
    // The same answer for an unknown player, an unfinished sign-up, and a block.
    rpc.mockResolvedValue({data: null, error: {code: '22023', message: 'Player not found.'}});

    await expect(getPlayerProfile(userId)).rejects.toMatchObject({
      code: 'player_not_found',
      message: "We couldn't find that player.",
    });
  });

  it('says player_not_found when no row comes back', async () => {
    rpc.mockResolvedValue({data: [], error: null});

    await expect(getPlayerProfile(userId)).rejects.toMatchObject({code: 'player_not_found'});
  });

  it('says not_signed_in without asking the server when signed out', async () => {
    getSession.mockResolvedValue({data: {session: null}});

    await expect(getPlayerProfile(userId)).rejects.toMatchObject({code: 'not_signed_in'});
    expect(rpc).not.toHaveBeenCalled();
  });

  it('maps "Not signed in." from the database to not_signed_in', async () => {
    rpc.mockResolvedValue({data: null, error: {code: '42501', message: 'Not signed in.'}});

    await expect(getPlayerProfile(userId)).rejects.toMatchObject({code: 'not_signed_in'});
  });

  it('leaves any other database error as is', async () => {
    const failure = {code: '08006', message: 'connection failure'};
    rpc.mockResolvedValue({data: null, error: failure});

    await expect(getPlayerProfile(userId)).rejects.toBe(failure);
  });

  it('leaves a permission error as is, so it is not mistaken for a missing sign-in', async () => {
    const failure = {code: '42501', message: 'permission denied for function player_profile'};
    rpc.mockResolvedValue({data: null, error: failure});

    await expect(getPlayerProfile(userId)).rejects.toBe(failure);
  });
});
