import {getInitials} from './initials';

describe('getInitials', () => {
  it.each([
    ['Noah Kim', 'NK'],
    ['Prince', 'P'],
    ['  jalen   de brunson ', 'JB'],
    ['Élodie Ñúñez', 'ÉÑ'],
    ['', ''],
  ])('%j → %j', (name, expected) => {
    expect(getInitials(name)).toBe(expected);
  });
});
