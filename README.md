<p align="center">
  <img src="public/pwa-512.png" alt="Padel logo" width="120" height="120" />
</p>

<h1 align="center">Padel</h1>

<p align="center">
  Americano tournaments, Team Americano and matches with your friends.<br />
  Scored courtside on your phone. Works offline.
</p>

<p align="center">
  <img src="public/og-image.png" alt="Padel: score your games with friends" width="600" />
</p>

---

Padel is a small web app for casual padel, used from your phone between games. It installs to your home screen, needs
no account, and keeps everything on your phone, so it works with no connection at all. Nothing leaves the phone
unless you broadcast a game.

## What you can play

- **Americano.** A tournament for 4 or more players on any number of courts. Partners rotate every round, each player
  scores the points their team wins, and the app makes the whole schedule up front with fair sit-outs. Play to any
  target from 8 to 32, as total points or first to.
- **Team Americano.** Americano with fixed partners: an even number of players, 4 or more, in teams of two that
  stay together all game. Only the opponents change, so every team meets every other once. Make the teams at
  random (shuffle as often as you like) or pick them slot by slot, and change either by hand. The standings,
  rounds and results image list teams ("Ana & Ben"). Mid game, teams join and leave two players at a time:
  menu, then Add or remove teams. Play again keeps the same teams.
- **Match.** Two pairs, scored point by point into games and sets. Best of 1, 3 or 5 sets, a tie-break when the games
  are level, advantage or golden point at 40–40, and undo for a mis-tap.

## Also

- Live standings for a tournament; set-by-set stats for a match.
- A results image to share on WhatsApp or save when the game ends. A tournament's shows each player's point
  difference (+/−) next to their points.
- Two players in one game can't have the same name: the field turns red and says so until the name is changed.
- Broadcast a game by link, so friends can follow the score live. Broadcasting stores a copy of that game online; a
  game that is never broadcast stays on your phone. Only a game still being played can be broadcast; once it is
  finished, its link shows the final result. Deleting a broadcast game takes the online copy away; friends who
  opened the link keep theirs as a finished game.
  With no connection the Live badge turns to a grey Offline, and broadcasting says so instead of waiting.
  A score that is not confirmed online after 3 seconds turns the badge to a grey "Sending…" until it is, and
  the app restarts its connection by itself, once. It also restarts it whenever the page comes back to the
  front. Tapping the badge restarts it by hand.
  Scores entered with no connection reach friends once it is back, even if the app was closed in between.
  The link is short: the site, then `/t/` or `/m/` and the game's 10-character id.
  What is copied is a one-line message with the game's name, then the link.
- Add an organiser: a second link, the watch link plus 8 characters, makes a friend an organiser too. They
  score, undo, edit names, hand out both links and finish the game. Only the person who made the game can
  delete it for everyone. From then on the game is kept online, so every organiser needs a connection to
  change it: with none, the screen says "Offline. You can't change it until you're back." and what that phone
  may do is greyed out. A score shows on the phone that entered it at once, without waiting for the
  connection. Two organisers scoring different courts at the same moment both keep their score; on the same
  court, the later one stays. With no connection,
  "Broadcast live" and "Add an organiser" are greyed out too.
  If the first organiser goes live with another game, a game with another organiser passes to one of them;
  with none yet, it closes like any other broadcast.
- A broadcast game finishes by itself 6 hours after it was made. There is no server doing this: each phone
  works it out when it opens the game, and the first organiser's phone to do so finishes it for everyone.
- Players join and leave a running Americano: menu, then Add or remove players. A new player plays from the round after the last
  one with a score; a player who leaves keeps their scores and is marked "left"; added again, they come back as a new player from 0. Scored rounds
  never change; the rest are made again. A player who leaves before their match this round is replaced by someone
  sitting out, or that match is dropped when nobody is. Each time the organiser picks **Same time** (the rounds left stay) or
  **Same matches** (rounds are added or taken away so everyone plays about the games they were due). Each choice
  shows the rounds left, whether it ends on time or takes longer, and whether everyone ends on the same number of
  matches. For a
  leaver whether their points are scaled up at the end or kept as scored. Not possible once the last round has a
  score. With another organiser, it needs a connection.
- Play again with the same people and settings in one tap.
- Saved after every score or point. Lock the phone or close the tab and nothing is lost.
- The same game open in two tabs stays the same in both: a score entered in one shows in the other, and so does its Live badge. A game made in one tab shows on the home screen of the other.
- A history of past games, filtered by kind.
- Made for a phone held upright. Turn a phone on its side and the app asks you to turn it back; tablets and
  computers show the same phone-width column either way.

## How Americano standings work

Each player's score is the total of the points their teams won. The player with the most points is first.

### When players are level on points

Ties are broken in this order. Each step is only used if the one before it leaves players level.

**1. Point difference.** Points scored minus points conceded, shown in the **+/−** column.

First to 16, three games each:

| Player | Scored | Conceded | +/− | Place |
| --- | --- | --- | --- | --- |
| Ana | 40 | 30 | +10 | 1 |
| Ben | 40 | 36 | +4 | 2 |

This step only matters in first-to games. In total-points games every game adds up to the same number, so two players
level on points are always level on difference too.

**2. Head-to-head.** Only the players still level are compared, and only the games where they stood on opposite sides of
the net. A player gets +1 for each of those games won and −1 for each lost. Games they played as partners don't count.

Ana, Ben and Cai are level on points and difference:

| Game between them | Winner |
| --- | --- |
| Ana's team v Ben's team | Ana |
| Ana's team v Cai's team | Ana |
| Ben's team v Cai's team | Ben |

Ana is +2, Ben is 0 (one won, one lost) and Cai is −2, so they finish in that order.

**3. Wins.** If head-to-head is level too (say Ana and Ben never faced each other, or won one each), the player who won
more games in the whole tournament goes higher.

**Still level?** The players share the place, and the next place is skipped: 1, 2, 2, 4. Players who share first place
all win the tournament.

### When players have played a different number of games

If the players don't fill the courts exactly, somebody sits out each round. Sit-outs are shared so nobody falls more
than one game behind, but a tournament can still end with some players a game short.

In the **final** standings, a player who played fewer games than the most anyone played has their points scaled up, as
if they had kept scoring at the same rate:

> points × most games played ÷ games played

| Player | Games | Points scored | Final points |
| --- | --- | --- | --- |
| Ana | 5 | 14 | 14 |
| Ben | 4 | 12 | 12 × 5 ÷ 4 = **15** |

Ben finishes above Ana. His point difference is scaled the same way, so +4 from four games counts as +5.

The result is not always a whole number: 13 points from 3 games, when others played 4, is 17.33, shown as 17.3.

A player who joined late is scaled up the same way. A player who left is too, unless they were removed with "Keep
as scored".

Nothing is scaled while the tournament is still going. A player with fewer games then may just not have played their
next one yet.

## Install

- **Chrome or Edge** (Android, Windows, Mac): tap **Install** on the home screen.
- **iPhone or iPad:** in Safari, tap Share, then **Add to Home Screen**.

## Running it locally

You need Node.js 20.19 or newer.

```bash
npm install
npm run dev        # start the dev server
npm test           # run the tests
npm run build      # build for production into dist/
npm run preview    # serve the build (needed to try offline mode and installing)
npm run emulators  # local Firebase, for broadcasting a game from the dev server
npm run shots      # in Chrome and Safari: compare every screen with its screenshot, and play whole games
npm run shots:quick  # the same at phone size in Chrome only, for a quicker check while working
```

`npm run shots` does two things, each in Chrome's engine and in Safari's:

- It opens the app at phone, tablet and desktop size, walks through its screens and compares each one with
  the image in `shots/images/` (Safari's are in the folders ending `-safari`). A screen that changed fails
  the run and leaves a picture of the difference in `test-results/`. If the change was meant, store the new
  images with `npm run shots -- --update-snapshots`. The images are not in the repo: the first run on a
  machine makes them, and fails once for doing so.
- At phone size it plays whole games by tapping (the `shots/flows-*.shots.ts` files): every kind of
  Americano, Team Americano and match from the first score to the result, the same game in two tabs, a broadcast
  followed by a friend, and a game scored by friends from phones of their own.
- It checks who may change a game online (`shots/rules.shots.ts`): the rules in `firestore.rules`, asked
  directly on the local emulators.

It starts the dev server and the local emulators itself, or uses the ones already running. Emulators left running fill up after about ten runs and refuse every write: restart them. The first time,
download its browsers with `npx playwright install chromium webkit`. `npm run shots:screens`, `shots:flows` and
`shots:rules` run one of the three parts, and `--project phone-safari` runs one size in one browser. Safari's engine on a Mac is not an iPhone: the
notch, the home bar and the installed app still need a real phone.

Built with React, Vite, TypeScript, Tailwind CSS and shadcn/ui. The rules live in plain functions in
[`src/lib/`](src/lib/), each with a test file whose test names read as the rules themselves.

## Deploying

It is a static site; any static host works. It is set up for Cloudflare Pages:

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Environment variable | `VITE_SITE_URL` = the site's address, no trailing slash |
| Environment variables | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` |

The four Firebase values are for broadcasting a game. They come from a Firebase project with anonymous sign-in and
Firestore turned on, and the rules in [`firestore.rules`](firestore.rules) published. Leave them out and the app
still works; the broadcast button is hidden.

Node is pinned in [`.node-version`](.node-version) and response headers live in
[`public/_headers`](public/_headers). Do not add a `404.html`: without one, Pages serves the app for every
address, which is how `/privacy` and `/terms` open and how the app shows its own 404 screen for anything else.

## License

Free and open source under the [MIT License](LICENSE).

