import {checkOutIfAway, getMyCheckIn} from './checkIns';
import {checkPresence} from './checkInPresence';
import {getCourt} from './courts';
import {getCheckInLocation} from './location';

jest.mock('./checkIns', () => {
  const actual = jest.requireActual('./checkIns');
  return {
    ...actual,
    getMyCheckIn: jest.fn(),
    checkOutIfAway: jest.fn(),
  };
});
jest.mock('./courts', () => ({getCourt: jest.fn()}));
jest.mock('./location', () => ({getCheckInLocation: jest.fn()}));

const getMine = getMyCheckIn as jest.MockedFunction<typeof getMyCheckIn>;
const away = checkOutIfAway as jest.MockedFunction<typeof checkOutIfAway>;
const court = getCourt as jest.MockedFunction<typeof getCourt>;
const reading = getCheckInLocation as jest.MockedFunction<typeof getCheckInLocation>;

const visit = {
  id: 4,
  courtId: 1,
  checkedInAt: '2026-11-03T20:00:00Z',
  expiresAt: '2026-11-03T23:00:00Z',
  checkedOutAt: null,
};

beforeEach(() => {
  jest.resetAllMocks();
  court.mockResolvedValue({
    id: 1,
    latitude: 47.66,
    longitude: -122.3,
  } as Awaited<ReturnType<typeof getCourt>>);
});

describe('checkPresence', () => {
  it('stops when there is no open visit', async () => {
    getMine.mockResolvedValue(null);

    await expect(checkPresence()).resolves.toEqual({action: 'stay', checkInId: null});
    expect(reading).not.toHaveBeenCalled();
    expect(away).not.toHaveBeenCalled();
  });

  it('asks and leaves the visit open when the reading fails', async () => {
    getMine.mockResolvedValue(visit);
    reading.mockResolvedValue({ok: false, reason: 'unavailable', canAskAgain: true});

    await expect(checkPresence()).resolves.toEqual({action: 'ask', checkInId: 4});
    expect(away).not.toHaveBeenCalled();
  });

  it('stays when the server says the reading is at the court', async () => {
    getMine.mockResolvedValue(visit);
    reading.mockResolvedValue({
      ok: true,
      coords: {latitude: 47.661, longitude: -122.301},
    });
    away.mockResolvedValue('here');

    await expect(checkPresence()).resolves.toEqual({action: 'stay', checkInId: 4});
    expect(away).toHaveBeenCalledWith(47.661, -122.301);
  });

  it('reports a checkout when the server closed the visit', async () => {
    getMine.mockResolvedValue(visit);
    reading.mockResolvedValue({
      ok: true,
      coords: {latitude: 47.7, longitude: -122.3},
    });
    away.mockResolvedValue('checked_out');

    await expect(checkPresence()).resolves.toEqual({action: 'check_out', checkInId: 4});
  });

  it('shares one attempt between two callers', async () => {
    let release: (value: typeof visit) => void = () => {};
    getMine.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    reading.mockResolvedValue({
      ok: true,
      coords: {latitude: 47.66, longitude: -122.3},
    });
    away.mockResolvedValue('here');

    const first = checkPresence();
    const second = checkPresence();
    release(visit);

    await expect(Promise.all([first, second])).resolves.toEqual([
      {action: 'stay', checkInId: 4},
      {action: 'stay', checkInId: 4},
    ]);
    expect(reading).toHaveBeenCalledTimes(1);
    expect(away).toHaveBeenCalledTimes(1);
  });
});
