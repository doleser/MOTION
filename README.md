# Motion

Motion is a mobile app for pickup basketball near the University of Washington. Find nearby court activity, join King of the Court, and arrange casual or ranked 1v1 games.

## Documentation

- **Living document (project spec):** [docs/LIVING_DOC.md](docs/LIVING_DOC.md), mirrored from the [Google Doc](https://docs.google.com/document/d/1OS1WY_1IL6_StwLFAFapJgoJ0kooe2TsrqxzqifeNa0/edit?usp=sharing)
- **For developers:** this README, the [coding guidelines](coding-guidelines.md), and a README in each source folder: [screens](src/screens/README.md), [components](src/components/README.md), [navigation](src/navigation/README.md), and [services](src/services/README.md)
- **For users:** the [short user guide](#short-user-guide) below and the [MOTION project page](https://doleser.github.io/MOTION/usability/).

## Short user guide

On a phone or emulator, follow [Set up and run](#set-up-and-run), then use the steps below. Once signed in, the bottom tabs are **Map**, **Search**, and **Profile**.

### Create an account

1. Choose **CREATE ACCOUNT**. Enter your name, email, and a password of at least 6 characters. Check **I'm 18 or older**, then **CONTINUE**.
2. Choose an available username: 3–16 letters, numbers, or underscores. Add optional position, height, and play-style tags, then an optional home court; **SKIP FOR NOW** is available on both steps.
3. Choose your experience level: beginner starts at 400 Elo, intermediate at 800, and advanced at 1200. Skipping starts at 800.
4. Review your setup and select **CREATE ACCOUNT** to save it and sign in. You can browse the map even if you decline the location request.

Returning players use **LOG IN** with their email and password.

### Find a court and check in

In **Map**, tap a court pin to preview activity, then **VIEW COURT DETAILS**. Switch **ALL COURTS** to **ACTIVE ONLY** to show courts with checked-in players. **HERE NOW** counts app check-ins, not everyone physically present.

At an available court, choose **CHECK IN** → **VERIFY LOCATION**. Allow location access and be within 150 m. If location is off, use **RETRY LOCATION CHECK**; if too far away, move closer and try again. You can still browse counts without checking in.

Check-in reveals eligible players at that court: King of the Court participants and your confirmed 1v1 opponent. It does not reveal every attendee, and your coordinates are not shown to other players. You can have one court check-in at a time; **Switch** changes courts. Visits expire after 3 hours: use **VERIFY CHECK-IN** when prompted. **GO TO COURT** reopens an active visit; **CHECK OUT** ends it and leaves any run.

### Play King of the Court

After checking in:

- Tap **JOIN QUEUE** for an existing run, or **START KING OF THE COURT**, choose **RANKED** or **CASUAL**, then **START RUN**. The starter becomes King. Use the session selector when several runs exist.
- When your spot opens, tap **I’M HERE** within 2 minutes. Missing once sends you to the back; missing twice consecutively removes you from the run.
- After playing, either player taps **GAME FINISHED — REPORT RESULT**, picks the winner, then **SUBMIT MY RESULT**. The opponent chooses **CONFIRM RESULT** or **DISPUTE**. An unanswered report auto-confirms after 5 minutes.
- The winner stays King and the loser rejoins the back. A dispute voids the game, sends both players to the back, and leaves the crown vacant. **LEAVE QUEUE** or **LEAVE RUN** keeps your court check-in active.

**HOW KOTC WORKS** opens the rules. Ranked games change Elo only after confirmation. Casual runs still report results to rotate players, with no Elo or ranked-record changes.

### Arrange a direct 1v1

1. In **Search**, enter a username and open a player profile to see their rating and record. Search shows profiles, not live locations.
2. Tap **CHALLENGE TO 1V1**, **CHOOSE A COURT**, and **CHOOSE A TIME**. Pick **Casual** or **Ranked** and a length of 15, 30, 45, or 60 minutes, then **SEND INVITATION**. Ranked Elo stakes come from the server.
3. Open the inbox icon at the top right of Search. In **CHALLENGES**, incoming invitations appear under **NEEDS YOUR ANSWER**. Open one and choose **ACCEPT INVITATION** or **DECLINE**. Accepted matches move to **UPCOMING**; outgoing invitations wait under **WAITING**. Unanswered invitations expire at their scheduled start.

### Play and finish a direct match

Open an accepted match in the inbox. From 30 minutes before its scheduled start, **CHECK IN** opens the meeting screen. Choose **CHECK IN AT MEETING COURT** and verify location. Your opponent's readiness becomes visible after you check in.

For ranked matches, once both players are checked in, either player taps **START MATCH**. This is available until the scheduled end and starts the match for both players. After playing, pick the winner and **SUBMIT MY RESULT**; **REPORT RESULT** reopens that screen. The opponent confirms or disputes through the inbox. Unanswered results auto-confirm after 24 hours; disputed games do not affect Elo or records.

Direct casual matches show **BOTH CHECKED IN · CASUAL MATCH** and have no start/result button or recorded result.

### View your profile

Elo is your competitive skill rating, which increases or decreases based on confirmed ranked match results.

**Profile** shows Elo, **WIN / LOSS**, **WIN RATE**, **STREAK**, and recent form. Records count confirmed ranked games only. **SIGN OUT** is below recent form; tap it and confirm **Sign out**. Use the same email and password to return.

### Beta notes

The flows above use the configured database and require its current migrations. Remaining limitations:

- **ON THE WAY**, neighborhood/access notes, and court-type text on map previews use sample or seeded metadata; court photos are not available yet. Court pins, check-in counts, KOTC activity, player search, and Elo stakes use database data.
- Development builds expose **PROTOTYPE / LOCATION SCENARIOS** for simulated GPS outcomes. Release builds use real location.
- Sign-up expects email confirmation to be disabled, as in the local Supabase configuration; hosted settings must match. Development builds (including Expo Go) show a placeholder **VERIFY YOUR EMAIL** pop-up after **Continue**: no email is sent, and **DEMO / EMAIL VERIFIED** moves on. There are no password-reset or profile-editing screens.

## Set up and run

You need Git, Node.js 22 (with npm), and the [Expo Go](https://expo.dev/go) app for Expo SDK 58 on your phone. An iOS simulator or Android emulator also works.

**1. Clone and install**

```bash
git clone https://github.com/doleser/MOTION.git
cd MOTION
npm ci
```

**2. Add the database keys**

`.env.example` already holds the hosted Supabase URL and anon key. Copy it to `.env` (on Windows PowerShell: `copy .env.example .env`):

```bash
cp .env.example .env
```

`.env` is gitignored, so don't commit it. The anon key is the public key the app is meant to use, and row-level security still limits what it can read and write. Never put the service role key (an admin secret) in `.env` or `.env.example`.

**3. Start the app**

```bash
npx expo start
```

The terminal may ask a few questions first, such as whether to log in to an Expo account or use a different port. Answer them before you scan. Until they're answered, Expo Go keeps waiting and then times out.

The terminal prints a QR code. Make sure your phone is on the same Wi-Fi as your computer, then scan it with Expo Go (Android) or the Camera app (iOS). For a simulator or emulator, press the key the terminal shows.

**4. Try it**

Create an account as described in the [short user guide](#short-user-guide).

If you change `.env` later, restart Expo with `npx expo start -c` so the app picks up the new values.

## Test

App checks, from the repository root (these don't need a database).

```bash
npm run lint
npx tsc --noEmit
npm test
```

Database checks. You don't need to run these to try the app: CI runs them on every pull request (see below). To run them yourself:

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and start it. `supabase start` runs a local database in Docker containers, so Docker has to be running first.
2. Run the two commands below from the repository root. The first `start` downloads the Supabase images and can take several minutes. Later starts are faster.

`supabase start` builds the database from the migrations and the seed, and `supabase test db` runs the SQL tests in [supabase/tests/database](supabase/tests/database). Run `npx supabase@2.122.0 stop` when you're done.

```bash
npx supabase@2.122.0 start
npx supabase@2.122.0 test db
```

To add an app test, put `src/services/<module>.test.ts` next to the module and run `npm test`. [src/services/auth.test.ts](src/services/auth.test.ts) is an example. For a database rule, add a SQL test file under `supabase/tests/database/` and run `npx supabase@2.122.0 test db`.

GitHub Actions runs the app checks and the database checks on every push and on every pull request to `main`. The workflow is [.github/workflows/ci.yml](.github/workflows/ci.yml). It doesn't use the hosted project. You can see runs at <https://github.com/doleser/MOTION/actions>.

## Repository layout

| Path | What it holds |
| --- | --- |
| [src/screens](src/screens/README.md) | One file per screen |
| [src/components](src/components/README.md) | Shared UI |
| [src/navigation](src/navigation/README.md) | Tab bar, stacks, and route types |
| [src/services](src/services/README.md) | The only code that talks to Supabase |
| [supabase/migrations](supabase/migrations) | Table definitions, in order |
| [supabase/tests/database](supabase/tests/database) | SQL tests for the database |
| [supabase/seed.sql](supabase/seed.sql) | The six seeded courts |
| [docs/](docs/LIVING_DOC.md) | The living document |
| [.github/workflows/ci.yml](.github/workflows/ci.yml) | Lint, type check, app tests, and database tests |
| [reports/](reports) | Weekly status reports |

## Reporting a bug

Open a [GitHub issue](https://github.com/doleser/MOTION/issues). Include the screen, the account you were using, and the error the server gave you.

## Authors

Jace Baptista-Allan (jacedba), Joonho Choi (joonhoc7), Reed Dolese (doleser), Daniel Park (dpark005), Owen Jennings (owenjenn), Johnny Nguyen (dtn24)

## License

[MIT](https://choosealicense.com/licenses/mit/)
