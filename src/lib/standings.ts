import { isTeamGame, teamNames } from "./tournament"
import type { Match, Player, PlayerId, Round } from "./types"

export interface StandingRow {
  playerId: PlayerId
  rank: number // 1-based; fully tied players share a rank (1, 2, 2, 4)
  played: number
  points: number // points used for ranking; includes `bonus` in final standings
  bonus: number // points added for games a player didn't get to play (final only)
  conceded: number
  diff: number // (scored - conceded), scaled the same way as points
  wins: number
  draws: number
  losses: number
}

// Rank players on scored matches only. Order: points, then point difference,
// then head-to-head among the players still tied, then wins.
//
// In final standings, a player who played fewer games than the most anyone
// played has their points (and difference) scaled up in proportion:
// 12 points from 4 games, when others played 5, counts as 15. Mid-tournament
// nobody is scaled — the others may simply not have played their extra game yet.
// Players in `notScaled` keep their points as scored (see keptAsScored).
export function computeStandings(
  players: PlayerId[],
  rounds: Round[],
  { final = false, notScaled = [] }: { final?: boolean; notScaled?: PlayerId[] } = {},
): StandingRow[] {
  const scored = rounds.flatMap((r) => r.matches).filter((m) => m.score !== null)
  const rows = new Map<PlayerId, StandingRow>(
    players.map((id) => [
      id,
      { playerId: id, rank: 0, played: 0, points: 0, bonus: 0, conceded: 0, diff: 0, wins: 0, draws: 0, losses: 0 },
    ]),
  )

  for (const match of scored) {
    const { a, b } = match.score!
    for (const [team, own, other] of [
      [match.teamA, a, b],
      [match.teamB, b, a],
    ] as const) {
      for (const id of team) {
        const row = rows.get(id)!
        row.played++
        row.points += own
        row.conceded += other
        if (own > other) row.wins++
        else if (own < other) row.losses++
        else row.draws++
      }
    }
  }
  for (const row of rows.values()) row.diff = row.points - row.conceded

  if (final) {
    const mostPlayed = Math.max(0, ...[...rows.values()].map((r) => r.played))
    for (const row of rows.values()) {
      if (row.played === 0 || row.played === mostPlayed || notScaled.includes(row.playerId)) continue
      const factor = mostPlayed / row.played
      const scaled = round2(row.points * factor)
      row.bonus = round2(scaled - row.points)
      row.points = scaled
      row.diff = round2(row.diff * factor)
    }
  }

  // Group by points + diff; inside each group, head-to-head decides.
  const byPointsAndDiff = [...rows.values()].sort((x, y) => y.points - x.points || y.diff - x.diff)
  const ordered: StandingRow[] = []
  const h2hOf = new Map<PlayerId, number>()
  for (let i = 0; i < byPointsAndDiff.length; ) {
    let j = i
    while (
      j < byPointsAndDiff.length &&
      byPointsAndDiff[j].points === byPointsAndDiff[i].points &&
      byPointsAndDiff[j].diff === byPointsAndDiff[i].diff
    ) j++
    const group = byPointsAndDiff.slice(i, j)
    const h2h = headToHead(group.map((r) => r.playerId), scored)
    for (const [id, v] of h2h) h2hOf.set(id, v)
    group.sort((x, y) => h2h.get(y.playerId)! - h2h.get(x.playerId)! || y.wins - x.wins)
    ordered.push(...group)
    i = j
  }

  ordered.forEach((row, i) => {
    const prev = ordered[i - 1]
    const tiedWithPrev =
      prev &&
      prev.points === row.points &&
      prev.diff === row.diff &&
      h2hOf.get(prev.playerId) === h2hOf.get(row.playerId) &&
      prev.wins === row.wins
    row.rank = tiedWithPrev ? prev.rank : i + 1
  })
  return ordered
}

// Players who left and were set to keep their points as scored: the final
// standings don't scale them up.
export function keptAsScored(players: Player[]): PlayerId[] {
  return players.filter((p) => p.left && !p.left.scaleUp).map((p) => p.id)
}

// The standings once the tournament is over: fewer games scaled up, except
// for leavers who keep their points as scored.
export function finalStandings({ players, rounds }: { players: Player[]; rounds: Round[] }): StandingRow[] {
  return computeStandings(
    players.map((p) => p.id),
    rounds,
    { final: true, notScaled: keptAsScored(players) },
  )
}

export interface TeamStandingRow extends StandingRow {
  team: number
  partners: PlayerId[] // in the order they are in the player list
}

// The standings of a Team Americano: one row per team, made from its
// players' rows. Partners always play together, so their rows are the same:
// a team has the points each of them scored. Ranks count teams, not players.
export function teamStandings(rows: StandingRow[], players: Player[]): TeamStandingRow[] {
  const teamOf = new Map(players.map((p) => [p.id, p.team]))
  const seen = new Set<number>()
  const teams: TeamStandingRow[] = []
  for (const row of rows) {
    const team = teamOf.get(row.playerId)
    if (team === undefined || seen.has(team)) continue
    seen.add(team)
    // Partners share every rank, so the players ahead are two to a team.
    const rank = (row.rank - 1) / 2 + 1
    const partners = players.filter((p) => p.team === team).map((p) => p.id)
    teams.push({ ...row, rank, team, partners })
  }
  return teams
}

// The standings as shown for a game: one row per team in a Team Americano,
// one per player otherwise. Fewer games are scaled up only in the final
// standings.
export function shownStandings(
  { players, rounds }: { players: Player[]; rounds: Round[] },
  { final = false }: { final?: boolean } = {},
): StandingRow[] {
  const rows = final
    ? finalStandings({ players, rounds })
    : computeStandings(
        players.map((p) => p.id),
        rounds,
      )
  return isTeamGame({ players }) ? teamStandings(rows, players) : rows
}

// The name on a standings row, by the row's player id. In a Team Americano
// that is the team's name, for either partner.
export function rowNames(players: Player[]): Map<PlayerId, string> {
  if (!isTeamGame({ players })) return playerNames(players)
  const teams = teamNames(players)
  return new Map(players.map((p) => [p.id, teams.get(p.team!) ?? p.name]))
}

// How many places each row moved in the final standings through the scaling
// for fewer games (see placesMovedByScaling). Partners move together, so in
// a Team Americano two player places are one team place.
export function shownPlacesMoved({ players, rounds }: { players: Player[]; rounds: Round[] }): Map<PlayerId, number> {
  const moved = placesMovedByScaling(
    players.map((p) => p.id),
    rounds,
    keptAsScored(players),
  )
  if (!isTeamGame({ players })) return moved
  return new Map([...moved].map(([id, places]) => [id, places / 2]))
}

// Each player's name, by id.
export function playerNames(players: Player[]): Map<PlayerId, string> {
  return new Map(players.map((p) => [p.id, p.name]))
}

// How many places each player moved in the final standings because points
// were scaled up for those with fewer games: 1 is one place up, -1 one
// place down. Players whose place did not change are left out.
export function placesMovedByScaling(
  players: PlayerId[],
  rounds: Round[],
  notScaled: PlayerId[] = [],
): Map<PlayerId, number> {
  const unscaled = new Map(computeStandings(players, rounds).map((row) => [row.playerId, row.rank]))
  const moved = new Map<PlayerId, number>()
  for (const row of computeStandings(players, rounds, { final: true, notScaled })) {
    const places = unscaled.get(row.playerId)! - row.rank
    if (places !== 0) moved.set(row.playerId, places)
  }
  return moved
}

// Each tied player's record against the others in the tie: +1 for every
// match won against one of them, -1 for every match lost, 0 for a draw.
// Partners don't count — only matches where they stood on opposite sides.
function headToHead(tied: PlayerId[], matches: Match[]): Map<PlayerId, number> {
  const result = new Map(tied.map((id) => [id, 0]))
  if (tied.length < 2) return result
  for (const match of matches) {
    const { a, b } = match.score!
    if (a === b) continue
    const [winners, losers] = a > b ? [match.teamA, match.teamB] : [match.teamB, match.teamA]
    for (const w of winners) {
      for (const l of losers) {
        if (result.has(w) && result.has(l)) {
          result.set(w, result.get(w)! + 1)
          result.set(l, result.get(l)! - 1)
        }
      }
    }
  }
  return result
}

// Two decimals is plenty for display and keeps float noise out of ties.
function round2(n: number): number {
  return Math.round(n * 100) / 100
}

// Whole numbers as they are; scaled points to one decimal (10.5, 13.3).
export function formatPoints(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

// A point difference with its sign: +12, -3, 0.
export function formatDiff(n: number): string {
  return n > 0 ? `+${formatPoints(n)}` : formatPoints(n)
}

// Everyone sharing first place (more than one on a tie). Nobody wins
// a tournament where no game was scored.
export function winners(rows: StandingRow[]): PlayerId[] {
  return rows.filter((r) => r.rank === 1 && r.played > 0).map((r) => r.playerId)
}

// "Ana", "Ana and Ben", "Ana, Ben and Cai".
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ""
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
}
