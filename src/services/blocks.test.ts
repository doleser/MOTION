import {blockPlayer, listMyBlocks, unblockPlayer} from './blocks';
import {supabase} from './supabase';

jest.mock('./supabase', () => ({supabase: {rpc: jest.fn()}}));

const rpc = supabase.rpc as jest.Mock;

const userId = '22222222-2222-2222-2222-222222222222';

beforeEach(() => {
  rpc.mockReset();
});

describe('blockPlayer', () => {
  it('calls block_user for the player', async () => {
    rpc.mockResolvedValue({data: null, error: null});

    await expect(blockPlayer(userId)).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith('block_user', {p_user_id: userId});
  });

  it.each([
    ['42501', 'Not signed in.', 'not_signed_in'],
    ['22023', 'Player not found.', 'player_not_found'],
  ])('maps %s "%s" to %s', async (code, message, expected) => {
    rpc.mockResolvedValue({data: null, error: {code, message}});

    await expect(blockPlayer(userId)).rejects.toMatchObject({code: expected});
  });

  it('leaves "You cannot block yourself." generic, because the app never offers it', async () => {
    const failure = {code: '22023', message: 'You cannot block yourself.'};
    rpc.mockResolvedValue({data: null, error: failure});

    await expect(blockPlayer(userId)).rejects.toBe(failure);
  });

  it('leaves any other database error as is', async () => {
    const failure = {code: '08006', message: 'connection failure'};
    rpc.mockResolvedValue({data: null, error: failure});

    await expect(blockPlayer(userId)).rejects.toBe(failure);
  });
});

describe('unblockPlayer', () => {
  it('calls unblock_user for the player', async () => {
    rpc.mockResolvedValue({data: null, error: null});

    await expect(unblockPlayer(userId)).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith('unblock_user', {p_user_id: userId});
  });

  it('maps "Not signed in." to not_signed_in', async () => {
    rpc.mockResolvedValue({data: null, error: {code: '42501', message: 'Not signed in.'}});

    await expect(unblockPlayer(userId)).rejects.toMatchObject({code: 'not_signed_in'});
  });

  it('leaves any other database error as is', async () => {
    const failure = {code: '08006', message: 'connection failure'};
    rpc.mockResolvedValue({data: null, error: failure});

    await expect(unblockPlayer(userId)).rejects.toBe(failure);
  });
});

describe('listMyBlocks', () => {
  it('calls get_my_blocks and maps the rows, keeping the database order', async () => {
    rpc.mockResolvedValue({
      data: [
        {user_id: 'cara', username: 'cara', blocked_at: '2026-11-29T20:00:00Z'},
        {user_id: 'bob', username: 'bob', blocked_at: '2026-11-28T20:00:00Z'},
      ],
      error: null,
    });

    await expect(listMyBlocks()).resolves.toEqual([
      {userId: 'cara', username: 'cara', blockedAt: new Date('2026-11-29T20:00:00Z')},
      {userId: 'bob', username: 'bob', blockedAt: new Date('2026-11-28T20:00:00Z')},
    ]);
    expect(rpc).toHaveBeenCalledWith('get_my_blocks');
  });

  it('returns an empty list when nobody is blocked', async () => {
    rpc.mockResolvedValue({data: [], error: null});

    await expect(listMyBlocks()).resolves.toEqual([]);
  });

  it('returns an empty list when the server sends no data', async () => {
    rpc.mockResolvedValue({data: null, error: null});

    await expect(listMyBlocks()).resolves.toEqual([]);
  });

  it('maps "Not signed in." to not_signed_in', async () => {
    rpc.mockResolvedValue({data: null, error: {code: '42501', message: 'Not signed in.'}});

    await expect(listMyBlocks()).rejects.toMatchObject({code: 'not_signed_in'});
  });

  it('leaves any other database error as is', async () => {
    const failure = {code: '08006', message: 'connection failure'};
    rpc.mockResolvedValue({data: null, error: failure});

    await expect(listMyBlocks()).rejects.toBe(failure);
  });
});
