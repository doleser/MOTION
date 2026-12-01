import {MAX_REPORT_REASON_LENGTH, reportPlayer} from './reports';
import {supabase} from './supabase';

jest.mock('./supabase', () => ({supabase: {rpc: jest.fn()}}));

const rpc = supabase.rpc as jest.Mock;

const userId = '22222222-2222-2222-2222-222222222222';

beforeEach(() => {
  rpc.mockReset();
});

describe('reportPlayer', () => {
  it('calls report_user with the player and the reason as typed', async () => {
    rpc.mockResolvedValue({data: null, error: null});

    await expect(reportPlayer(userId, '  Harassing me in chat  ')).resolves.toBeUndefined();
    // The database trims the reason; the service sends it unchanged.
    expect(rpc).toHaveBeenCalledWith('report_user', {
      p_user_id: userId,
      p_reason: '  Harassing me in chat  ',
    });
  });

  it.each([
    ['42501', 'Not signed in.', 'not_signed_in'],
    ['22023', 'Player not found.', 'player_not_found'],
    ['22023', 'Reason is required.', 'invalid_report_reason'],
    ['22023', 'Reason is too long.', 'invalid_report_reason'],
    ['22023', 'Already reported.', 'already_reported'],
  ])('maps %s "%s" to %s', async (code, message, expected) => {
    rpc.mockResolvedValue({data: null, error: {code, message}});

    await expect(reportPlayer(userId, 'reason')).rejects.toMatchObject({code: expected});
  });

  it('leaves "You cannot report yourself." generic, because the app never offers it', async () => {
    const failure = {code: '22023', message: 'You cannot report yourself.'};
    rpc.mockResolvedValue({data: null, error: failure});

    await expect(reportPlayer(userId, 'reason')).rejects.toBe(failure);
  });

  it('leaves any other database error as is', async () => {
    const failure = {code: '08006', message: 'connection failure'};
    rpc.mockResolvedValue({data: null, error: failure});

    await expect(reportPlayer(userId, 'reason')).rejects.toBe(failure);
  });
});

describe('MAX_REPORT_REASON_LENGTH', () => {
  it('matches the 500 characters the reports table allows', () => {
    // If this changes, change reports_reason_length and report_user to match.
    expect(MAX_REPORT_REASON_LENGTH).toBe(500);
  });
});
