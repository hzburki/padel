import { gcd } from "./americano"
import { courtsInPlay, pickBench, shuffle, type Rng } from "./bench"
import type { Match, Round, Team } from "./types"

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
  // Many full attempts with different random choices; keep the fairest. A
  // round can paint the later ones into a corner, and a schedule is small.
  let best: Round[] = []
  let bestCost = Infinity
  for (let attempt = 0; attempt < 30; attempt++) {
    const rounds = buildSchedule(teams, courts, roundCount, rng)
    const cost = meetingCost(rounds)
    if (cost < bestCost) {
      best = rounds
      bestCost = cost
    }
  }
  return best
}

// Teams go by their place in the list while the schedule is made.
type Meetings = Map<string, number>
const key = (x: number, y: number) => (x < y ? `${x}|${y}` : `${y}|${x}`)
const met = (meetings: Meetings, x: number, y: number) => meetings.get(key(x, y)) ?? 0

function buildSchedule(teams: Team[], courts: number, roundCount: number, rng: Rng): Round[] {
  const ids = teams.map((_, i) => String(i))
  const games = new Map(ids.map((id) => [id, 0]))
  const meetings: Meetings = new Map()
  const rounds: Round[] = []

  for (let r = 0; r < roundCount; r++) {
    const { benched, order } = pickRound(ids, games, meetings, courts, rng)

    const matches: Match[] = []
    for (let m = 0; m < order.length / 2; m++) {
      const [a, b] = [order[2 * m], order[2 * m + 1]]
      matches.push({ court: m + 1, teamA: teams[a], teamB: teams[b], score: null })
      meetings.set(key(a, b), met(meetings, a, b) + 1)
    }
    for (const t of order) games.set(String(t), (games.get(String(t)) ?? 0) + 1)
    rounds.push({ matches, benched: benched.flatMap((id) => teams[Number(id)]) })
  }
  return rounds
}

// Who sits out and who plays whom in one round. Which of the teams tied on
// games sit out decides who can meet, so a few draws of the bench are tried
// and the one with the fewest repeat meetings wins.
function pickRound(ids: string[], games: Map<string, number>, meetings: Meetings, courts: number, rng: Rng) {
  let best = { benched: [] as string[], order: [] as number[] }
  let bestCost = Infinity
  for (let draw = 0; draw < 10; draw++) {
    const benched = pickBench(ids, games, courts, rng, TEAMS_PER_COURT)
    const order = pairUp(ids.filter((id) => !benched.includes(id)).map(Number), meetings, rng)
    const cost = roundCost(order, meetings)
    if (cost < bestCost) {
      best = { benched, order }
      bestCost = cost
    }
  }
  return best
}

// How many times the teams paired in this order have met before.
function roundCost(order: number[], meetings: Meetings): number {
  let cost = 0
  for (let m = 0; m < order.length / 2; m++) cost += met(meetings, order[2 * m], order[2 * m + 1])
  return cost
}

// Order the playing teams so that each two in a row are one match, meeting
// as few times before as possible: a few random starts, each improved by
// swapping teams until no swap helps.
function pairUp(playing: number[], meetings: Meetings, rng: Rng): number[] {
  const matchCost = (order: number[], m: number) => met(meetings, order[2 * m], order[2 * m + 1])

  let best = playing
  let bestCost = Infinity
  for (let start = 0; start < 6; start++) {
    const order = shuffle(playing, rng)
    let improved = true
    while (improved) {
      improved = false
      for (let i = 0; i < order.length; i++) {
        for (let j = i + 1; j < order.length; j++) {
          const mi = Math.floor(i / 2)
          const mj = Math.floor(j / 2)
          if (mi === mj) continue
          const before = matchCost(order, mi) + matchCost(order, mj)
          ;[order[i], order[j]] = [order[j], order[i]]
          const after = matchCost(order, mi) + matchCost(order, mj)
          if (after < before) improved = true
          else [order[i], order[j]] = [order[j], order[i]]
        }
      }
    }
    const cost = roundCost(order, meetings)
    if (cost < bestCost) {
      best = order
      bestCost = cost
    }
  }
  return best
}

// Sum of squared meeting counts, by team: lower means the teams meet each
// other more evenly across the schedule.
function meetingCost(rounds: Round[]): number {
  const counts = new Map<string, number>()
  for (const { matches } of rounds) {
    for (const { teamA, teamB } of matches) {
      const k = [teamA.join(), teamB.join()].sort().join("|")
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
  }
  let cost = 0
  for (const c of counts.values()) cost += c * c
  return cost
}
