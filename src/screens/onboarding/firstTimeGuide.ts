/**
 * The first-time guide's text, in one place so it's easy to edit. Figma:
 * "GUIDE / First-time player — quick start" (node 2806:1961).
 *
 * Steps 03 and 04 differ from the frame on purpose, to match the app: you
 * send a challenge before waiting for replies, and King of the Court games
 * are reported even when they're casual (only casual 1v1 matches aren't).
 */

export interface GuideStep {
  /** "01". */
  number: string;
  title: string;
  body: string;
}

export const GUIDE_TEXT = {
  eyebrow: 'MOTION / QUICK START',
  title: 'FIND YOUR\nNEXT GAME.',
  intro: 'A quick guide to getting on the court.',
  button: 'GOT IT — FIND A COURT',
} as const;

export const GUIDE_STEPS: readonly GuideStep[] = [
  {
    number: '01',
    title: 'FIND A COURT',
    body: 'Tap a Map pin, then VIEW COURT DETAILS to see the court.',
  },
  {
    number: '02',
    title: 'CHECK IN & PLAY KOTC',
    body: 'At the court, verify your location. Start King of the Court or join a queue; tap I’M HERE when called.',
  },
  {
    number: '03',
    title: 'CHALLENGE A PLAYER',
    body: 'Find a player in Search and send a challenge. Watch the inbox for replies, then check in and START MATCH for ranked 1v1.',
  },
  {
    number: '04',
    title: 'REPORT & CONFIRM',
    body: 'After a ranked 1v1 or any King of the Court game, report the winner. Your opponent confirms or disputes; see your Elo and record in Profile.',
  },
];
