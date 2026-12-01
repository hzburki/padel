import type { Player, PlayerId, Round } from "./types"

export type Rng = () => number // returns [0, 1), like Math.random

// How many games each player has been scheduled into so far.
export function countGamesPlayed(players: PlayerId[], rounds: Round[]): Map<PlayerId, number> {
  const games = new Map(players.map((id) => [id, 0]))
  for (const round of rounds) {
    for (const match of round.matches) {
      for (const id of [...match.teamA, ...match.teamB]) {
        games.set(id, (games.get(id) ?? 0) + 1)
      }
    }
  }
  return games
}

// Games each player still in counts as having, for who sits out next. A
// player who joined mid game counts as having the fewest games of anyone in
// before them, counted up to the round they joined, plus what they played
// since. So they sit out as often as the others.
export function gamesCounted(players: Player[], rounds: Round[]): Map<PlayerId, number> {
  const stillIn = players.filter((p) => !p.left)
  const startedWith = (joiner: Player): number => {
    const joinedAt = joiner.joinedAt
    if (joinedAt === undefined) return 0
    const before = stillIn.filter((p) => (p.joinedAt ?? 0) < joinedAt)
    if (before.length === 0) return 0
    const games = countGamesPlayed(before.map((p) => p.id), rounds.slice(0, joinedAt))
    return Math.min(...before.map((p) => (games.get(p.id) ?? 0) + startedWith(p)))
  }
  const games = countGamesPlayed(stillIn.map((p) => p.id), rounds)
  return new Map(stillIn.map((p) => [p.id, (games.get(p.id) ?? 0) + startedWith(p)]))
}

// How many matches run at once: limited by courts and by players. A court
// holds 4 players, or 2 teams in a Team Americano.
export function courtsInPlay(count: number, courts: number, perCourt = 4): number {
  return Math.min(courts, Math.floor(count / perCourt))
}

// Who sits out the next round. Only players who don't fit on a court sit,
// and they are the ones with the most games so far, ties broken at random.
// Repeating this every round keeps max(games) - min(games) <= 1.
// In a Team Americano the ids are teams, and a court holds 2 of them.
export function pickBench(
  players: PlayerId[],
  gamesPlayed: Map<PlayerId, number>,
  courts: number,
  rng: Rng = Math.random,
  perCourt = 4,
): PlayerId[] {
  const benchSize = players.length - perCourt * courtsInPlay(players.length, courts, perCourt)
  if (benchSize === 0) return []

  // Shuffle first so the stable sort leaves tied players in random order.
  const shuffled = shuffle(players, rng)
  shuffled.sort((x, y) => (gamesPlayed.get(y) ?? 0) - (gamesPlayed.get(x) ?? 0))
  return shuffled.slice(0, benchSize)
}

export function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
