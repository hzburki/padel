import { gcd } from "./americano"
import { courtsInPlay, pickBench, shuffle, type Rng } from "./bench"
import type { Match, PlayerId, Round, Team } from "./types"

// Team Americano: fixed pairs, and only the opponents change. A court holds
// 2 teams. The rounds store player pairs, as in Americano, so scoring works
// the same; each pair is always one team.
const TEAMS_PER_COURT = 2

// The suggested number of rounds: enough for every team to meet every other
// team once, rounded up so that every team ends on the same number of games.
export function suggestedTeamRounds(teamCount: number, courts: number): number {
  const matchesPerRound = courtsInPlay(teamCount, courts, TEAMS_PER_COURT)
  const meetings = (teamCount * (teamCount - 1)) / 2
  const roundRobin = Math.ceil(meetings / matchesPerRound)
  const cycle = teamCount / gcd(teamCount, TEAMS_PER_COURT * matchesPerRound)
  return Math.ceil(roundRobin / cycle) * cycle
}

// The whole Team Americano schedule, made before round 1. Each round sits out
// the teams with the most games (pickBench), then pairs the rest so that
// teams meet each other as evenly as possible. Results never change it.
export function generateTeamSchedule(teams: Team[], courts: number, roundCount: number, rng: Rng = Math.random): Round[] {
  return continueTeamSchedule([], teams, new Map(), courts, roundCount, rng)
}

// The rounds to play after `kept`, made with the same rules for the teams
// still in. Meetings in the kept rounds count as already played.
// `startGames` is what each player counts as having so far (gamesCounted in
// bench.ts); a team counts as what its first player has. Returns only the
// new rounds.
export function continueTeamSchedule(
  kept: Round[],
  teams: Team[],
  startGames: Map<PlayerId, number>,
  courts: number,
  roundCount: number,
  rng: Rng = Math.random,
): Round[] {
  // Many full attempts with different random choices; keep the fairest. A
  // round can paint the later ones into a corner, and a schedule is small.
  // Stop early once one is as fair as any could be.
  const keptMet = keptMeetings(kept, teams)
  const matchCount = roundCount * courtsInPlay(teams.length, courts, TEAMS_PER_COURT)
  const fairest = fairestCost(keptMet, teams.length, matchCount)
  let best: Round[] = []
  let bestCost = Infinity
  for (let attempt = 0; attempt < 200 && bestCost > fairest; attempt++) {
    const meetings = keptMet.slice()
    const rounds = buildSchedule(meetings, teams, startGames, courts, roundCount, rng)
    const cost = meetingCost(meetings, teams.length)
    if (cost < bestCost) {
      best = rounds
      bestCost = cost
    }
  }
  return best
}

// How often each two teams met, by their place in the list: an n × n grid,
// filled both ways.
type Meetings = Int32Array
const meet = (meetings: Meetings, n: number, x: number, y: number) => {
  meetings[x * n + y]++
  meetings[y * n + x]++
}

function buildSchedule(
  meetings: Meetings,
  teams: Team[],
  startGames: Map<PlayerId, number>,
  courts: number,
  roundCount: number,
  rng: Rng,
): Round[] {
  const n = teams.length
  const ids = teams.map((_, i) => String(i))
  const games = new Map(teams.map((team, i) => [String(i), startGames.get(team[0]) ?? 0]))
  const rounds: Round[] = []

  for (let r = 0; r < roundCount; r++) {
    const { benched, order } = pickRound(ids, games, meetings, n, courts, rng)

    const matches: Match[] = []
    for (let m = 0; m < order.length / 2; m++) {
      const [a, b] = [order[2 * m], order[2 * m + 1]]
      matches.push({ court: m + 1, teamA: teams[a], teamB: teams[b], score: null })
      meet(meetings, n, a, b)
    }
    for (const t of order) games.set(String(t), (games.get(String(t)) ?? 0) + 1)
    rounds.push({ matches, benched: benched.flatMap((id) => teams[Number(id)]) })
  }
  return rounds
}

// How often the teams still in met in the kept rounds, by their place in
// `teams`. Teams no longer in are left out.
function keptMeetings(kept: Round[], teams: Team[]): Meetings {
  const n = teams.length
  const place = new Map(teams.flatMap((team, i) => team.map((id) => [id, i] as const)))
  const meetings: Meetings = new Int32Array(n * n)
  for (const { matches } of kept) {
    for (const { teamA, teamB } of matches) {
      const a = place.get(teamA[0])
      const b = place.get(teamB[0])
      if (a !== undefined && b !== undefined) meet(meetings, n, a, b)
    }
  }
  return meetings
}

// Who sits out and who plays whom in one round. Which of the teams tied on
// games sit out decides who can meet, so a few draws of the bench are tried
// and the one with the fewest repeat meetings wins. No repeat is the best a
// round can do.
function pickRound(ids: string[], games: Map<string, number>, meetings: Meetings, n: number, courts: number, rng: Rng) {
  let best = { benched: [] as string[], order: [] as number[] }
  let bestCost = Infinity
  for (let draw = 0; draw < 10 && bestCost > 0; draw++) {
    const benched = pickBench(ids, games, courts, rng, TEAMS_PER_COURT)
    const sitting = new Set(benched)
    const { order, cost } = pairUp(ids.filter((id) => !sitting.has(id)).map(Number), meetings, n, rng)
    if (cost < bestCost) {
      best = { benched, order }
      bestCost = cost
    }
  }
  return best
}

// Order the playing teams so that each two in a row are one match, meeting
// as few times before as possible: a few random starts, each improved by
// swapping teams until no swap helps.
function pairUp(playing: number[], meetings: Meetings, n: number, rng: Rng): { order: number[]; cost: number } {
  const matchCost = (order: number[], m: number) => meetings[order[2 * m] * n + order[2 * m + 1]]

  let best = playing
  let bestCost = Infinity
  for (let start = 0; start < 6 && bestCost > 0; start++) {
    const order = shuffle(playing, rng)
    let improved = true
    while (improved) {
      improved = false
      for (let i = 0; i < order.length; i++) {
        for (let j = (Math.floor(i / 2) + 1) * 2; j < order.length; j++) {
          const mi = Math.floor(i / 2)
          const mj = Math.floor(j / 2)
          const before = matchCost(order, mi) + matchCost(order, mj)
          if (before === 0) continue
          ;[order[i], order[j]] = [order[j], order[i]]
          const after = matchCost(order, mi) + matchCost(order, mj)
          if (after < before) improved = true
          else [order[i], order[j]] = [order[j], order[i]]
        }
      }
    }
    let cost = 0
    for (let m = 0; m < order.length / 2; m++) cost += matchCost(order, m)
    if (cost < bestCost) {
      best = order
      bestCost = cost
    }
  }
  return { order: best, cost: bestCost }
}

// Sum of squared meeting counts over every two teams: lower means the teams
// meet each other more evenly.
function meetingCost(meetings: Meetings, n: number): number {
  let cost = 0
  for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) cost += meetings[x * n + y] ** 2
  return cost
}

// The lowest meetingCost any schedule could reach: the new matches spread
// over the two teams that have met least, level by level. Bench and court
// limits can keep a schedule above it, never below.
function fairestCost(meetings: Meetings, n: number, matchCount: number): number {
  const counts: number[] = []
  for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) counts.push(meetings[x * n + y])
  if (counts.length === 0) return 0
  // Raise the lowest counts to `level` while the matches last.
  let level = Math.min(...counts)
  let left = matchCount
  for (;;) {
    const atOrBelow = counts.filter((c) => c <= level).length
    if (atOrBelow > left) break
    left -= atOrBelow
    level++
  }
  let cost = 0
  for (const c of counts) cost += Math.max(c, level) ** 2
  return cost + left * (2 * level + 1)
}
