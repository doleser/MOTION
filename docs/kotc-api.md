# King of the Court (KOTC): backend contract

**For:** the KOTC backend (#37). **Used by:** `src/services/kotc.ts` and the checked-in court screen.

This is the interface the app is built against while the backend is written in parallel. The **RPC names, arguments, JSON shape, error messages and realtime topic are the contract**. If any of them change, update this file and tell the FE side. The schema in section 3 is a suggestion: build it however you like as long as the functions behave as described.

Conventions are the same as the existing migrations:
- `security definer`, `set search_path = ''`.
- `grant execute … to authenticated` and revoke from `public, anon`.
- `42501 'Not signed in.'` when `auth.uid()` is null.
- `22023` with a fixed message for rule violations.

---

## 1. Rules (beta)

These come from the team's KOTC rules post, plus the decisions made since. The server enforces all of them; the app never decides queue order.

**Sessions**
- A court can run several sessions at once. They are numbered per court ("Session 1", "Session 2") and shown with the host's username.
- Whoever starts a session is its host and its first King, and picks **ranked or casual** for the whole session.
- Only players checked in at the court can see its sessions or take part in them.
- A session ends when nobody is left in it: no King, nobody on court, nobody waiting. There is no inactivity timeout.
- The host has no special powers in the beta. The host name is for display only and stays the same even if the host leaves.

**Joining and leaving**
- **Join** puts the player at the back of the line. There is no code and no approval.
- A player is in at most one session. Joining or starting another one removes them from the first.
- A player can leave at any time.
- Checking out, or the check-in expiring, removes the player from their session.
- A player under a ranked ban (`profiles.ranked_banned_until > now()`) cannot join or start a **ranked** session. Casual is fine.

**Games and the queue**
- The King plays the first player in the line. The winner stays as (or becomes) King; the loser goes to the back. There is no win limit.
- If the King leaves, the crown is vacant and the next two players play for it. The confirmed winner becomes King with streak 1.
- If nobody is waiting, the King waits.

**"I'm here" (no-shows)**
- The player first in line gets **2 minutes to tap "I'm here"**. The timer starts only **when a spot on court opens for them**:
  - when the game in progress gets a confirmed or disputed result,
  - when the King leaves, or
  - right away, if they reach the front while a spot is already free.
- While a game is still being played, the player first in line has **no deadline**.
- Tapping "I'm here" in time puts them **on court** and resets their miss count.
- The first miss sends them to the back of the line. A second miss **in a row** removes them from the session; they can join again.
- After any miss, the new first player in line gets their own 2 minutes, if a spot is open.
- When **two** spots are open (the crown is vacant and nobody is on court), the first **two** players in line get their 2 minutes at the same time, so the crown game isn't held up by one player at a time.

**Results** (same flow as 1v1)
- Either player on court reports who won. The other player confirms or disputes with the existing `confirm_result` / `dispute_result`.
- The other player has **5 minutes**. With no response, the result auto-confirms in favor of the reporter.
- The queue does not move while a result is pending.
- **Ranked:** Elo moves after every confirmed game (the existing `finalize_confirmed_game`). This replaces the living doc's "Elo at session end".
- **Casual:** same steps, no Elo. `finalize_confirmed_game` already skips Elo when `ranked = false`.

**Disputes**
- A dispute voids the game, so there is no Elo change.
- **Both** players go to the back of the line, and the crown becomes vacant. The next two play for it. Order at the back: the challenger first, then the King. In a vacant-crown game, they go in the order they stepped on court.
- KOTC disputes **do not** count toward the 1v1 dispute warnings (5 in a month → 7-day ranked ban).

**Edge cases**
- **The winner left before the result resolved:** Elo still applies (ranked), but the leaver doesn't come back. The crown is vacant, and the loser, if still in the session, goes to the back.
- **A ranked ban starts mid-session** (from a 1v1 dispute): the player keeps their spot. The ban only blocks new joins and starts.

---

## 2. Visibility

| Who | Sees |
|---|---|
| Not checked in at the court | Only counts: `session_live` and `kotc_waiting` on `get_court` / `nearby_courts` (section 7). No names. |
| Checked in at the court | Every session at that court, with usernames, real names and Elo. |

`get_court_players` changes:
1. **Now:** return `real_name` as well (the app shows full names in rows).
2. **Later, agreed rule:** return only KOTC participants plus the caller's confirmed 1v1 opponent. Everyone else is just a count. The app renders whatever comes back, so this needs no app change.

**Blocked players in KOTC (decided).** Blocks don't affect KOTC. Every player in a session is shown normally to everyone checked in at the court, including players who blocked them or whom they blocked. They will meet in person on court anyway, and hiding them would make the line look wrong.
- `get_court_sessions` does **not** filter or hide anyone because of blocks.
- `get_court_players` keeps filtering blocks as it does today. That's the "who's here" list, not the line.

---

## 3. Suggested schema

These names follow the living doc (`sessions`, `session_players`).

```sql
create table public.sessions (
  session_id      bigint generated always as identity primary key,
  court_id        bigint not null references public.courts (court_id) on delete restrict,
  session_number  integer not null,              -- per court, see start_kotc_session
  host_id         uuid references public.profiles (user_id) on delete set null,
  ranked          boolean not null,
  started_at      timestamptz not null default now(),
  ended_at        timestamptz,                   -- null while running
  king_id         uuid references public.profiles (user_id) on delete set null,
  king_streak     integer not null default 0,
  last_event_kind text check (last_event_kind in ('disputed')),
  last_event_at   timestamptz
);
-- Session numbers are unique among running sessions at a court.
create unique index sessions_running_number on public.sessions (court_id, session_number)
  where ended_at is null;

create table public.session_players (
  session_id        bigint not null references public.sessions (session_id) on delete cascade,
  user_id           uuid not null references public.profiles (user_id) on delete cascade,
  state             text not null check (state in ('waiting', 'on_court', 'left')),
  -- Line order for 'waiting'. Take it from a sequence, not a timestamp, so ties can't happen.
  -- Going to the back = a new value from the sequence.
  queue_position    bigint,
  on_court_at       timestamptz,                 -- when they stepped on court; orders on_court in the JSON
  here_deadline     timestamptz,                 -- only for the first 1–2 waiting players, only while a spot is open
  missed_here_count integer not null default 0,  -- misses in a row
  joined_at         timestamptz not null default now(),
  left_at           timestamptz,
  left_reason       text check (left_reason in ('left', 'checked_out', 'no_show', 'switched')),
  primary key (session_id, user_id)              -- rejoining = reset this row to waiting at the back
);
-- One active session per player.
create unique index session_players_one_active on public.session_players (user_id)
  where state <> 'left';

alter table public.games add column session_id bigint references public.sessions (session_id);
-- One unconfirmed result at a time per session.
create unique index games_one_pending_per_session on public.games (session_id)
  where status = 'pending' and session_id is not null;
```

- **King and players on court:**
  - The King is `sessions.king_id`, and is not a `session_players` row in state `on_court`.
  - "On court" means the challenger(s): one while there is a King, up to two while the crown is vacant.
  - If you'd rather model the King as `state = 'king'`, that's fine: only the JSON in section 4 is fixed.
- **Elo history:** the living-doc TODO for `elo_history.session_id` isn't needed, because each KOTC game has its own `games` row now. `elo_history.game_id` → `games.session_id` already links them.
- **Clients:** no direct insert, update or delete on these tables, same as `check_ins`. All writes go through the functions below.

---

## 4. Read: `get_court_sessions`

```sql
get_court_sessions(p_court_id bigint) returns jsonb
```

- Returns a JSON **array** of the running sessions at the court, ordered by `session_number`.
- Returns `'[]'` (not an error) if the caller isn't checked in at the court. This matches `get_court_players`.
- Run the "I'm here" expiry logic (section 6) for these sessions before reading, so a missed deadline never shows as still active, even between cron runs. Optional but recommended. If you do this, the function writes, so declare it `volatile`, not `stable`.

Each element:

```jsonc
{
  "session_id": 12,
  "court_id": 6,
  "session_number": 1,
  "host_id": "uuid",
  "host_username": "jbrunson",
  "ranked": true,
  "started_at": "2026-11-24T19:02:11Z",

  // null while the crown is vacant
  "king": {
    "user_id": "uuid", "username": "jbrunson", "real_name": "Jalen Brunson",
    "elo": 1718,
    "streak": 4                              // wins in a row as King in this session
  },

  // challengers playing now (not the King): 0 or 1 with a King, 0–2 while vacant.
  // Order = order they stepped on court.
  "on_court": [
    {"user_id": "uuid", "username": "kingjames", "real_name": "LeBron James", "elo": 1588}
  ],

  // waiting players in line order; [0] is up next
  "queue": [
    {"user_id": "uuid", "username": "noahk", "real_name": "Noah Kim", "elo": 1506,
     "here_deadline": null},                 // timestamptz; only on the first 1–2 entries, only while a spot is open
    {"user_id": "uuid", "username": "theop", "real_name": "Theo Park", "elo": 1462,
     "here_deadline": null}
  ],

  // the reported, not yet confirmed or disputed result, if any
  "pending_result": {
    "game_id": 345,
    "reported_by": "uuid",
    "winner_id": "uuid",
    "confirm_by": "2026-11-24T19:20:00Z"     // created_at + 5 minutes
  },

  // most recent notable event, or null; shown as a one-line notice
  "last_event": {"kind": "disputed", "at": "2026-11-24T19:15:00Z"}
}
```

Notes:
- `elo` is the player's current `profiles.elo`.
- `last_event`: clear it, or just let the app ignore old ones, when the next result is confirmed. The app shows the notice only while `at` is within the last 2 minutes.
- **Not needed:** "players ahead of you". The app works it out from `on_court.length` + position in `queue`.

---

## 5. Writes

All of these:
- Lock the session row (`select … for update`) before reading or changing its players, so concurrent taps are applied one at a time.
- Call the internal `kotc_settle(session_id)` (section 6) before returning.
- Broadcast a change (section 8).

### `start_kotc_session(p_court_id bigint, p_ranked boolean) returns bigint`
Returns the new `session_id`.
- **Guards:**
  - Caller is signed in and checked in at `p_court_id` (`is_checked_in_at`).
  - The court is `active`.
  - If `p_ranked`, the caller is not ranked-banned.
- **Effects:**
  1. Remove the caller from any other active session (`left_reason = 'switched'`).
  2. Create the session with `host_id = king_id = caller` and `king_streak = 0`.
  3. Set `session_number` to the **lowest number not used by a running session** at that court (1, 2, … reused once a session ends). Lock the court row first (`select … from courts … for update`). Otherwise two simultaneous starts pick the same number, and one fails on the unique index with an unmapped `23505`.

### `join_kotc_session(p_session_id bigint) returns void`
- **Guards:**
  - The session exists and is running.
  - The caller is checked in at its court.
  - Ranked session → the caller is not ranked-banned.
- **Already in this session:** a no-op. A double tap is not an error.
- **Effects:**
  - Leave any other session (`switched`).
  - Upsert the `session_players` row as `waiting` with a fresh `queue_position` (back of the line), `missed_here_count = 0`, `here_deadline = null`.
  - Settle: if they're now first and a spot is open, they get a deadline.

### `leave_kotc_session(p_session_id bigint) returns void`
- **Guards:** the caller is in this session (King, on court, or waiting).
- **Effects by role:**
  - **King:** `king_id = null`, `king_streak = 0` (crown vacant). Anyone on court stays there and waits for a second player.
  - **On court or waiting:** state `left`, `left_reason = 'left'`.
- **Pending result:** leaving does **not** touch it. It still confirms, disputes or auto-confirms as normal, so leaving can't be used to dodge a loss. When it resolves, the leaver is not put back into the line.
- **No result reported yet:** the game is simply abandoned (no `games` row exists), and the freed spot opens for the next player.
- Settle; end the session if it's now empty.

### `confirm_kotc_here(p_session_id bigint) returns void`
- **Guards:**
  - The caller is waiting and has a `here_deadline`, which means a spot is open for them.
  - `now() <= here_deadline`. If it has passed, raise `Not up next.` **without** applying the miss: raising an exception rolls back the whole call, so a miss written here would be lost. The cron job, or the expiry-on-read in `get_court_sessions`, applies it instead.
- **Effects:** state `on_court`, `on_court_at = now()`, `here_deadline = null`, `missed_here_count = 0`.

### `report_kotc_result(p_session_id bigint, p_winner_id uuid) returns bigint`
Returns `game_id`. *(Next FE PR, but please include it in the same backend work.)*
- **Guards:**
  - The caller is playing: the King plus one challenger, or the two players for a vacant crown.
  - Exactly two players are playing.
  - `p_winner_id` is one of them.
  - No pending result exists for the session.
- **Effects:**
  - Insert into `games` with `session_id`, `court_id`, `ranked = sessions.ranked`, `status = 'pending'`, `reported_by = caller`, plus the matching `winning_side`.
  - Insert two `game_players` rows (side 1 / side 2).
  - The queue doesn't move until the result is resolved (below).

### Resolving a KOTC result (changes to existing functions)
`confirm_result`, `dispute_result` and `finalize_confirmed_game` stay the entry points. Check that none of them assume `challenge_id` is set; KOTC games have `challenge_id = null`. For games with `session_id is not null`:

- **Confirmed** (by the other player, or auto), after the existing Elo step: call `kotc_after_result(game_id)`:
  - **King won:** `king_streak += 1`; the challenger goes to the back of the line (`waiting`, new `queue_position`).
  - **Challenger won:** the old King goes to the back; the challenger becomes King with `king_streak = 1`.
  - **Vacant crown:** the winner becomes King with streak 1; the loser goes to the back.
  - Players who left the session meanwhile are not put back.
  - Then settle, which starts the next player's 2 minutes.
- **Disputed:**
  - Skip the ranked-ban warning count (`where games.session_id is null` in that count).
  - Set `last_event = disputed`.
  - Put both players at the back (the challenger first, then the King).
  - `king_id = null`, `king_streak = 0`.
  - Settle.
- **Auto-confirm** after **5 minutes** for session games. Keep 24 hours for 1v1. Either add a condition on `session_id` in `auto_confirm_results`, or add a separate `auto_confirm_kotc_results()` on its own cron.

---

## 6. Internal functions and jobs

Revoke these from `public, anon, authenticated`.

**`kotc_settle(p_session_id)`.** Run it after every change, with the session row locked:
1. **Spots open** = `(king_id is null ? 2 : 1) − count(on_court)`. It is **0 while a result is pending**.
2. The first *spots open* waiting players (1 or 2) each get `here_deadline = now() + interval '2 minutes'` if they don't have one yet.
3. Every other waiting player has no deadline. Clear any that remain (for example, when a spot closes because someone else stepped on court).
4. If nobody is left (no King, nobody on court, nobody waiting), set `ended_at = now()`.

**`kotc_expire_here()`.** Cron job for every waiting player in a running session whose `here_deadline < now()`:
- `missed_here_count += 1` and clear the deadline.
- Count now 1 → back of the line (new `queue_position`).
- Count now 2 → state `left`, `left_reason = 'no_show'`.
- Then settle (the next player gets 2 minutes) and broadcast.

Schedule it with `cron.schedule('kotc-expire-here', '15 seconds', …)` if our pg_cron version accepts second intervals. Otherwise use every minute, and rely on `get_court_sessions` applying expiries on read (section 4) so the app never shows a stale deadline.

**Check-out and expiry.** Add an `after update of checked_out_at on check_ins` trigger. When `checked_out_at` goes from null to a value, apply the same effects as `leave_kotc_session` for that user, with `left_reason = 'checked_out'`. This covers `check_out()`, "Still here? No", and `expire_check_ins()` in one place.

---

## 7. Counts for the map and Court Details (public)

Add these to `get_court` and `nearby_courts`. They replace the stubs in `src/services/courts.ts`:

| Column | Meaning |
|---|---|
| `session_live boolean` | At least one running session at the court. |
| `kotc_waiting integer` | Total players waiting across those sessions. |

These are counts only, with no names, so they are fine for players who aren't checked in.

---

## 8. Realtime

- After any change to a session or its players, call:

  ```sql
  realtime.send(jsonb_build_object('courtId', court_id), 'changed', 'kotc:' || court_id, true)
  ```

  This is one message per transaction per court (not per row) if you can manage it.
- The payload has **no names**. The app responds by calling `get_court_sessions`.
- Read policy on `realtime.messages`: only players checked in at that court.

  ```sql
  create policy "Checked-in players read KOTC updates" on realtime.messages
    for select to authenticated
    using (
      extension = 'broadcast'
      and realtime.topic() like 'kotc:%'
      and public.is_checked_in_at(split_part(realtime.topic(), ':', 2)::bigint)
    );
  ```

- No insert policy, so clients can't send on the topic.
- Also call `broadcast_court_count(court_id)` when `session_live` or `kotc_waiting` changes, so the map refreshes.
- Target: other phones at the court see a change within **5 seconds**. That's the living-doc number for check-ins, and it applies here too.

---

## 9. Errors

The app maps these exact messages. Error code `42501` is used only for the sign-in error; every other row is `22023`.

| Message | When |
|---|---|
| `Not signed in.` | `auth.uid()` is null |
| `Not checked in.` | the caller isn't checked in at the session's court |
| `Court is not available.` | starting at a court that isn't `active` |
| `Session not found.` | no such session, or it has ended |
| `Ranked play is paused.` | ranked-banned player joins or starts a ranked session |
| `Not in session.` | leaving a session you aren't in |
| `Not up next.` | `confirm_kotc_here` with no deadline, or after the deadline has passed |
| `Not playing.` | `report_kotc_result` by someone not on court |
| `Winner must be playing.` | `p_winner_id` isn't one of the two players |
| `Result already reported.` | a pending result already exists |

---

## 10. Concurrency checklist

- [ ] Every write locks the `sessions` row first. Lock any `profiles` rows second, in `user_id` order, the same as `lock_players`.
- [ ] `session_players_one_active` prevents being in two sessions even if two joins race.
- [ ] `games_one_pending_per_session` prevents two simultaneous reports.
- [ ] Cron jobs use `for update skip locked` (like `auto_confirm_results`), so they never block a player's tap.
- [ ] `queue_position` comes from a sequence, so there are never ties.

---

## 11. pgTAP tests to include

- **Start:** caller becomes King; numbering reuses the lowest free number; ranked start blocked when banned; not checked in → error.
- **Join:** back of the line; leaves other session; double join is a no-op; ranked join blocked when banned, casual allowed.
- **Leave:** as King → vacant crown; last player → session ended; pending result unaffected.
- **Check-out / expiry:** the trigger removes the player from their session.
- **"I'm here":**
  - no deadline while a game is in progress;
  - deadline set when a spot opens; both of the first two players get one when the crown is vacant and the court is empty;
  - a confirm after the deadline fails and the miss is still applied (by the cron job or on read);
  - confirm puts them on court and resets misses;
  - first miss → back of the line;
  - second miss in a row → removed;
  - a confirm in between resets the count.
- **Results:**
  - King win → streak +1, loser at the back;
  - challenger win → new King with streak 1;
  - vacant-crown game → winner King;
  - casual → no Elo;
  - ranked → Elo moves;
  - 5-minute auto-confirm.
- **Dispute:** voided; both at the back; crown vacant; no ranked-ban warning counted.
- **Winner left before the result resolved:** Elo applies; crown vacant; loser at the back.
- **Concurrent starts at one court:** they get different session numbers, with no `23505` error.
- **Visibility:** `get_court_sessions` returns `[]` for a player who isn't checked in; the realtime policy rejects them.
- **Blocks:** a blocker and a blocked player in the same session both appear normally to each other and to everyone else.

---

## 12. Open questions

1. Should `last_event` cover more than disputes later, for example "Noah missed I'm here"? The app ignores kinds it doesn't know, so new kinds can be added safely.
2. Multi-hoop gyms: is "several sessions per court" enough, or do we want named hoops later? (`courts` TODO about `court_count`.)
