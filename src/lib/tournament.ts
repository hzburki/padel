import { continueSchedule, endsEven, generateSchedule, sameMatchesRounds } from "./americano"
import { courtsInPlay, gamesCounted, shuffle, type Rng } from "./bench"
import { continueTeamSchedule, generateTeamSchedule } from "./team-schedule"
import { isValidTarget, MAX_TARGET, MIN_TARGET } from "./scoring"
import type { Player, PlayerId, SavedEvent, Score, ScoringMode, Team, Tournament } from "./types"

export const MIN_PLAYERS = 4
export const MAX_ROUNDS = 99

export interface SetupInput {
  name: string
  playerNames: string[] // as typed; blanks are ignored
  courts: number
  target: number
  scoringMode: ScoringMode
  roundCount: number
}

export function cleanPlayerNames(names: string[]): string[] {
  return names.map(cleanPlayerName).filter((n) => n !== "")
}

// Trimmed, first letter upper case ("ana" → "Ana"); the rest is left as
// typed, so "McKay" or "de Vries" keep their own casing after the first letter.
export function cleanPlayerName(name: string): string {
  return capitaliseFirst(name.trim())
}

// For a name still being typed: the first letter goes upper case straight
// away, and nothing else is touched, so spaces can still be typed.
export function capitaliseFirst(name: string): string {
  const n = name.trimStart()
  return n.charAt(0).toLocaleUpperCase() + n.slice(1)
}

// More courts than players can fill would only sit empty.
export function maxCourts(playerCount: number): number {
  return Math.max(1, Math.floor(playerCount / 4))
}

// What stops the tournament from starting, worded for the organiser.
export function setupProblems(input: SetupInput): string[] {
  const problems: string[] = []
  const names = cleanPlayerNames(input.playerNames)

  if (input.name.trim() === "") problems.push("Give the tournament a name.")
  if (names.length < MIN_PLAYERS) {
    const missing = MIN_PLAYERS - names.length
    problems.push(`Add ${missing} more player${missing === 1 ? "" : "s"}. A match needs 4.`)
  }
  const duplicate = duplicateName(names)
  if (duplicate) problems.push(`Two players are called ${duplicate}. Give them different names.`)
  if (!Number.isInteger(input.courts) || input.courts < 1 || input.courts > maxCourts(names.length)) {
    const max = maxCourts(names.length)
    problems.push(max === 1 ? "Use 1 court. 8 players are needed for 2." : `Pick between 1 and ${max} courts.`)
  }
  if (!isValidTarget(input.target)) {
    problems.push(`Pick a point target from ${MIN_TARGET} to ${MAX_TARGET}.`)
  }
  if (!Number.isInteger(input.roundCount) || input.roundCount < 1 || input.roundCount > MAX_ROUNDS) {
    problems.push(`Pick between 1 and ${MAX_ROUNDS} rounds.`)
  }
  return problems
}

// The first name that appears twice, ignoring case; null if all differ.
export function duplicateName(names: string[]): string | null {
  const seen = new Set<string>()
  for (const name of names) {
    const k = name.toLowerCase()
    if (seen.has(k)) return name
    seen.add(k)
  }
  return null
}

// Where a name repeats one earlier in the list, ignoring case and the
// spaces around it. The first of the two is left alone, and so are blanks.
export function repeatedNames(names: string[]): Set<number> {
  const seen = new Set<string>()
  const repeated = new Set<number>()
  names.forEach((name, i) => {
    const k = name.trim().toLowerCase()
    if (k === "") return
    if (seen.has(k)) repeated.add(i)
    seen.add(k)
  })
  return repeated
}

// A Team Americano: its players have teams. Nothing else marks it.
export const isTeamGame = ({ players }: { players: Player[] }) => players.some((p) => p.team !== undefined)

// Each team's name in a Team Americano, "Ana & Ben", by team number. The
// partners are named in the order of the player list.
export function teamNames(players: Player[]): Map<number, string> {
  const names = new Map<number, string>()
  for (const { name, team } of players) {
    if (team !== undefined) names.set(team, names.has(team) ? `${names.get(team)} & ${name}` : name)
  }
  return names
}

// Who sits out a round, by name: each team as "Ana & Ben" in a Team
// Americano, in the order they first appear.
export function sittingOut(benched: PlayerId[], players: Player[]): string[] {
  const byId = new Map(players.map((p) => [p.id, p]))
  if (!isTeamGame({ players })) return benched.map((id) => byId.get(id)?.name ?? "")
  const teams = teamNames(players)
  return [...new Set(benched.map((id) => byId.get(id)?.team))].map((team) => (team === undefined ? "" : (teams.get(team) ?? "")))
}

export interface CreateDeps {
  now: number
  newId: () => string
  rng?: Rng
}

// Build a ready-to-play tournament with its whole schedule. Call only once
// setupProblems() is empty.
export function createTournament(input: SetupInput, { now, newId, rng }: CreateDeps): Tournament {
  const players = cleanPlayerNames(input.playerNames).map((name) => ({ id: newId(), name }))
  return {
    version: 4,
    kind: "americano",
    id: newId(),
    name: input.name.trim(),
    createdAt: now,
    scoringMode: input.scoringMode,
    target: input.target,
    courts: input.courts,
    players,
    rounds: generateSchedule(
      players.map((p) => p.id),
      input.courts,
      input.roundCount,
      rng,
    ),
    finished: false,
  }
}

// Team Americano setup: the team cards, two slots each, holding a player's
// name or null for an empty slot. Names are unique (setupProblems), so a
// name is the player while the game is being set up.
export type TeamSlots = [string | null, string | null][]

// Every player in a team, paired at random.
export function randomTeams(names: string[], rng: Rng = Math.random): TeamSlots {
  const shuffled = shuffle(names, rng)
  return Array.from({ length: Math.ceil(names.length / 2) }, (_, i) => [shuffled[2 * i], shuffled[2 * i + 1] ?? null])
}

// The cards after the name list changed: a removed name leaves its slot
// empty, and a new name is in no team. There is a card for every two
// players; when there are too many, the emptiest go first.
export function fitTeams(teams: TeamSlots, names: string[]): TeamSlots {
  const kept: TeamSlots = teams.map(([a, b]) => [a !== null && names.includes(a) ? a : null, b !== null && names.includes(b) ? b : null])
  const wanted = Math.ceil(names.length / 2)
  while (kept.length < wanted) kept.push([null, null])
  while (kept.length > wanted) {
    const filled = kept.map((card) => card.filter((n) => n !== null).length)
    kept.splice(filled.lastIndexOf(Math.min(...filled)), 1)
  }
  return kept
}

// The players in no team, in the order they were entered.
export function unteamed(teams: TeamSlots, names: string[]): string[] {
  const placed = new Set(teams.flat())
  return names.filter((n) => !placed.has(n))
}

// × on a slot: that player is in no team.
export function clearSlot(teams: TeamSlots, card: number, slot: 0 | 1): TeamSlots {
  return teams.map((pair, i) => (i === card ? (pair.map((n, j) => (j === slot ? null : n)) as TeamSlots[number]) : pair))
}

// Put a player in an empty slot. A player already in a team must be taken
// out of it first, and a taken slot stays as it is: both return the cards
// unchanged.
export function fillSlot(teams: TeamSlots, card: number, slot: 0 | 1, name: string): TeamSlots {
  if (teams[card][slot] !== null || teams.flat().includes(name)) return teams
  return teams.map((pair, i) => (i === card ? (pair.map((n, j) => (j === slot ? name : n)) as TeamSlots[number]) : pair))
}

// The problem with an odd number of players in a team game: half a team.
export const TEAMS_OF_TWO = "Add or remove a player. Teams are 2 each."

// What stops a Team Americano from starting: the Americano setup first,
// then teams of two with every player in one.
export function teamSetupProblems(input: SetupInput, teams: TeamSlots | null): string[] {
  const problems = setupProblems(input)
  if (problems.length > 0) return problems
  const names = cleanPlayerNames(input.playerNames)
  if (names.length % 2 !== 0) return [TEAMS_OF_TWO]
  if (teams === null || unteamed(teams, names).length > 0) return ["Put every player in a team."]
  return []
}

// Build a ready-to-play Team Americano. Teams are numbered 1, 2, 3… in the
// order of `teams`. Call only once teamSetupProblems() is empty.
export function createTeamTournament(input: SetupInput, teams: [string, string][], { now, newId, rng }: CreateDeps): Tournament {
  const players = teams.flatMap((pair, i) => pair.map((name) => ({ id: newId(), name, team: i + 1 })))
  const pairs = teams.map((_, i) => [players[2 * i].id, players[2 * i + 1].id] as [PlayerId, PlayerId])
  return {
    version: 4,
    kind: "americano",
    id: newId(),
    name: input.name.trim(),
    createdAt: now,
    scoringMode: input.scoringMode,
    target: input.target,
    courts: input.courts,
    players,
    rounds: generateTeamSchedule(pairs, input.courts, input.roundCount, rng),
    finished: false,
  }
}

// What a new tournament starts from when the same group plays again: the
// people still in and the settings, not the schedule or the scores.
export interface PreviousSetup {
  playerNames: string[]
  courts: number
  target: number
  scoringMode: ScoringMode
  teams?: [string, string][] // a Team Americano: the teams still in, by name
}

export function previousSetup(tournament: Tournament): PreviousSetup {
  const byId = new Map(tournament.players.map((p) => [p.id, p.name]))
  return {
    playerNames: tournament.players.filter((p) => !p.left).map((p) => p.name),
    courts: tournament.courts,
    target: tournament.target,
    scoringMode: tournament.scoringMode,
    ...(isTeamGame(tournament) && {
      teams: teamsStillIn(tournament.players).map((pair) => pair.map((id) => byId.get(id) ?? "") as [string, string]),
    }),
  }
}

// The first round that still has a match without a score; equals
// rounds.length once every match is scored.
export function currentRoundIndex(tournament: Tournament): number {
  const i = tournament.rounds.findIndex((r) => r.matches.some((m) => m.score === null))
  return i === -1 ? tournament.rounds.length : i
}

// A copy of the tournament with one match's score set (or cleared with null).
// Matches are found by round and court number.
export function setScore(
  tournament: Tournament,
  roundIndex: number,
  court: number,
  score: Score | null,
): Tournament {
  return {
    ...tournament,
    rounds: tournament.rounds.map((round, r) =>
      r !== roundIndex
        ? round
        : { ...round, matches: round.matches.map((m) => (m.court === court ? { ...m, score } : m)) },
    ),
  }
}

export function unscoredMatchCount(tournament: Tournament): number {
  return tournament.rounds.flatMap((r) => r.matches).filter((m) => m.score === null).length
}

// What stops a rename from being saved. `playerNames` is in the same order
// as tournament.players. Once finished, player names are fixed and ignored.
export function renameProblems(tournament: Tournament, name: string, playerNames: string[]): string[] {
  const problems: string[] = []
  if (name.trim() === "") problems.push("Give the tournament a name.")
  if (tournament.finished) return problems
  const names = playerNames.map((n) => n.trim())
  if (names.some((n) => n === "")) problems.push("Every player needs a name.")
  // A player who left may share a name with one still in.
  const namesIn = names.filter((n, i) => n !== "" && !tournament.players[i]?.left)
  const duplicate = duplicateName(namesIn)
  if (duplicate) problems.push(`Two players are called ${duplicate}. Give them different names.`)
  return problems
}

// A copy with new names. Only names change: player ids stay the same, so
// the schedule and every score still point at the right people. Once the
// tournament is finished only its own name can change.
export function renameTournament(tournament: Tournament, name: string, playerNames: string[]): Tournament {
  return {
    ...tournament,
    name: name.trim(),
    players: tournament.finished
      ? tournament.players
      : tournament.players.map((p, i) => ({ ...p, name: cleanPlayerName(playerNames[i] ?? "") || p.name })),
  }
}

// After a player joins or leaves: keep the rounds left as they are, or
// change them so everyone plays about the games they were due.
export type HowLong = "sameTime" | "sameMatches"

// The first round a player change can rebuild: the one after the last round
// with any score. Rounds before it are kept as they are.
export function firstOpenRound(tournament: Tournament): number {
  const lastScored = tournament.rounds.findLastIndex((r) => r.matches.some((m) => m.score !== null))
  return lastScored + 1
}

const stillIn = (players: Player[]) => players.filter((p) => !p.left)

// The teams still in, each as its two players, in the order of the list.
function teamsStillIn(players: Player[]): Team[] {
  const byTeam = new Map<number, PlayerId[]>()
  for (const { id, team } of stillIn(players)) {
    if (team !== undefined) byTeam.set(team, [...(byTeam.get(team) ?? []), id])
  }
  return [...byTeam.values()] as Team[]
}

// How many rounds are left after the change to `players` (the whole new
// list, players who left included).
function roundsLeft(tournament: Tournament, players: Player[], howLong: HowLong): number {
  const from = firstOpenRound(tournament)
  const maxRounds = MAX_ROUNDS - from
  const left = tournament.rounds.length - from
  if (howLong === "sameTime") return Math.min(left, maxRounds)
  const before = stillIn(tournament.players).length
  const after = stillIn(players).length
  return sameMatchesRounds({
    games: [...gamesCounted(players, tournament.rounds.slice(0, from)).values()],
    places: 4 * courtsInPlay(after, tournament.courts),
    before: { rounds: left, places: 4 * courtsInPlay(before, tournament.courts), players: before },
    maxRounds,
  })
}

// Both ways to play on after the change to `players`, for the organiser to
// choose from: the rounds each leaves, and whether everyone still in ends on
// the same number of games (a joiner counts the games gamesCounted gives).
export type HowLongChoices = Record<HowLong, { rounds: number; even: boolean }>

function howLongChoices(tournament: Tournament, players: Player[]): HowLongChoices {
  const from = firstOpenRound(tournament)
  const games = [...gamesCounted(players, tournament.rounds.slice(0, from)).values()]
  const places = 4 * courtsInPlay(stillIn(players).length, tournament.courts)
  const choice = (howLong: HowLong) => {
    const rounds = roundsLeft(tournament, players, howLong)
    return { rounds, even: endsEven(games, places, rounds) }
  }
  return { sameTime: choice("sameTime"), sameMatches: choice("sameMatches") }
}

// The tournament with the new player list and every round after the kept
// ones made again, for the players (or teams) still in.
function rebuild(tournament: Tournament, players: Player[], howLong: HowLong, rng?: Rng): Tournament {
  const from = firstOpenRound(tournament)
  const kept = tournament.rounds.slice(0, from)
  const games = gamesCounted(players, kept)
  const count = roundsLeft(tournament, players, howLong)
  const rounds = isTeamGame({ players })
    ? continueTeamSchedule(kept, teamsStillIn(players), games, tournament.courts, count, rng)
    : continueSchedule(
        kept,
        stillIn(players).map((p) => p.id),
        games,
        tournament.courts,
        count,
        rng,
      )
  return { ...tournament, players, rounds: [...kept, ...rounds] }
}

// Why no player can join or leave right now, or null if they can.
export function cannotChangePlayers(tournament: Tournament): string | null {
  if (tournament.finished) return "The tournament is finished."
  if (firstOpenRound(tournament) === tournament.rounds.length) return "All rounds are played. Finish the tournament."
  return null
}

// What stops a player from being added, worded for the organiser.
export function addPlayerProblems(tournament: Tournament, name: string): string[] {
  const stop = cannotChangePlayers(tournament)
  if (stop) return [stop]
  // Partners come and go together (addTeam).
  if (isTeamGame(tournament)) return ["Add a whole team."]
  const clean = cleanPlayerName(name)
  if (clean === "") return ["Type a name."]
  // A player who left can come back under the same name, as a new player.
  if (stillIn(tournament.players).some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
    return [`${clean} is taken in this tournament. Pick another name.`]
  }
  return []
}

// The choices for adding a player, for the organiser to see before confirming.
export function howLongAfterAdd(tournament: Tournament): HowLongChoices {
  return howLongChoices(tournament, [...tournament.players, newPlayer(tournament, "", "")])
}

function newPlayer(tournament: Tournament, id: PlayerId, name: string): Player {
  return { id, name: cleanPlayerName(name), joinedAt: firstOpenRound(tournament) }
}

// A copy with one more player, who plays from the round after the last one
// with a score. The rounds up to it are kept; the rest are made again. Call
// only once addPlayerProblems() is empty.
export function addPlayer(
  tournament: Tournament,
  name: string,
  howLong: HowLong,
  { newId, rng }: { newId: () => string; rng?: Rng },
): Tournament {
  return rebuild(tournament, [...tournament.players, newPlayer(tournament, newId(), name)], howLong, rng)
}

// What stops a player from being removed, worded for the organiser.
export function removePlayerProblems(tournament: Tournament): string[] {
  const stop = cannotChangePlayers(tournament)
  if (stop) return [stop]
  // Partners come and go together (removeTeam).
  if (isTeamGame(tournament)) return ["Remove the whole team."]
  if (stillIn(tournament.players).length <= MIN_PLAYERS) return [`At least ${MIN_PLAYERS} players must stay in.`]
  return []
}

function withLeaver(tournament: Tournament, id: PlayerId, scaleUp: boolean): Player[] {
  return tournament.players.map((p) => (p.id === id ? { ...p, left: { scaleUp } } : p))
}

// The leaver taken out of any unscored match in the kept rounds (the partly
// scored one). The player sitting out with the fewest games takes their
// place, ties picked at random, so the other 3 keep their match. With nobody
// sitting out, the match is dropped and the other 3 sit out instead.
function withoutLeaverInKeptRounds(tournament: Tournament, id: PlayerId, rng: Rng = Math.random): Tournament {
  const from = firstOpenRound(tournament)
  const rounds = tournament.rounds.map((round, r) => {
    const match = round.matches.find((m) => m.score === null && [...m.teamA, ...m.teamB].includes(id))
    if (r >= from || !match) return round
    const games = gamesCounted(tournament.players, tournament.rounds.slice(0, r))
    const sub = shuffle(round.benched, rng).sort((x, y) => (games.get(x) ?? 0) - (games.get(y) ?? 0))[0]
    if (sub === undefined) {
      return {
        matches: round.matches.filter((m) => m !== match),
        benched: [...round.benched, ...match.teamA, ...match.teamB].filter((p) => p !== id),
      }
    }
    const swap = (team: [PlayerId, PlayerId]) => team.map((p) => (p === id ? sub : p)) as [PlayerId, PlayerId]
    return {
      matches: round.matches.map((m) => (m === match ? { ...m, teamA: swap(m.teamA), teamB: swap(m.teamB) } : m)),
      benched: round.benched.filter((p) => p !== sub),
    }
  })
  return { ...tournament, rounds }
}

// The choices for removing a player, for the organiser to see before confirming.
export function howLongAfterRemove(tournament: Tournament, id: PlayerId): HowLongChoices {
  return howLongChoices(withoutLeaverInKeptRounds(tournament, id), withLeaver(tournament, id, true))
}

// A copy where the player has left: their scored games stay and they play
// no more. The rounds up to the last one with a score are kept, with someone
// else in their unscored match there; the rest are made again without them.
// Call only once removePlayerProblems() is empty.
export function removePlayer(
  tournament: Tournament,
  id: PlayerId,
  howLong: HowLong,
  scaleUp: boolean,
  rng?: Rng,
): Tournament {
  return rebuild(withoutLeaverInKeptRounds(tournament, id, rng), withLeaver(tournament, id, scaleUp), howLong, rng)
}

// What stops a team from being added, worded for the organiser.
export function addTeamProblems(tournament: Tournament, names: [string, string]): string[] {
  const stop = cannotChangePlayers(tournament)
  if (stop) return [stop]
  const [a, b] = names.map(cleanPlayerName)
  if (a === "" || b === "") return ["Type both names."]
  if (a.toLowerCase() === b.toLowerCase()) return ["Give the two players different names."]
  // Players who left can come back under the same names, as a new team.
  const taken = [a, b].find((n) => stillIn(tournament.players).some((p) => p.name.toLowerCase() === n.toLowerCase()))
  if (taken) return [`${taken} is taken in this tournament. Pick another name.`]
  return []
}

// The two players of a new team. It takes the number after the highest so
// far, never a removed team's, so its rows and scores never mix with theirs.
function newTeam(tournament: Tournament, ids: [PlayerId, PlayerId], names: [string, string]): Player[] {
  const team = Math.max(0, ...tournament.players.map((p) => p.team ?? 0)) + 1
  return ids.map((id, i) => ({ ...newPlayer(tournament, id, names[i]), team }))
}

// The choices for adding a team, for the organiser to see before confirming.
export function howLongAfterAddTeam(tournament: Tournament): HowLongChoices {
  return howLongChoices(tournament, [...tournament.players, ...newTeam(tournament, ["?1", "?2"], ["", ""])])
}

// A copy with one more team, which plays from the round after the last one
// with a score. The rounds up to it are kept; the rest are made again.
// Call only once addTeamProblems() is empty.
export function addTeam(
  tournament: Tournament,
  names: [string, string],
  howLong: HowLong,
  { newId, rng }: { newId: () => string; rng?: Rng },
): Tournament {
  return rebuild(tournament, [...tournament.players, ...newTeam(tournament, [newId(), newId()], names)], howLong, rng)
}

// What stops a team from being removed, worded for the organiser.
export function removeTeamProblems(tournament: Tournament): string[] {
  const stop = cannotChangePlayers(tournament)
  if (stop) return [stop]
  if (teamsStillIn(tournament.players).length <= 2) return ["At least 2 teams must stay in."]
  return []
}

function withTeamLeft(tournament: Tournament, team: number, scaleUp: boolean): Player[] {
  return tournament.players.map((p) => (p.team === team ? { ...p, left: { scaleUp } } : p))
}

// The leaving team taken out of any unscored match in the kept rounds (the
// partly scored one). The team sitting out with the fewest games takes its
// place, ties picked at random, so the other team keeps its match. With no
// team sitting out, the match is dropped and the other team sits out.
function withoutTeamInKeptRounds(tournament: Tournament, team: number, rng: Rng = Math.random): Tournament {
  const from = firstOpenRound(tournament)
  const teamOf = new Map(tournament.players.map((p) => [p.id, p.team]))
  const leaving = (pair: Team) => teamOf.get(pair[0]) === team
  const rounds = tournament.rounds.map((round, r) => {
    const match = round.matches.find((m) => m.score === null && (leaving(m.teamA) || leaving(m.teamB)))
    if (r >= from || !match) return round
    const staying = leaving(match.teamA) ? match.teamB : match.teamA
    const games = gamesCounted(tournament.players, tournament.rounds.slice(0, r))
    const sitting = teamsStillIn(tournament.players).filter(([id]) => round.benched.includes(id))
    const sub = shuffle(sitting, rng).sort(([x], [y]) => (games.get(x) ?? 0) - (games.get(y) ?? 0))[0]
    if (sub === undefined) {
      return { matches: round.matches.filter((m) => m !== match), benched: [...round.benched, ...staying] }
    }
    const swap = (pair: Team) => (leaving(pair) ? sub : pair)
    return {
      matches: round.matches.map((m) => (m === match ? { ...m, teamA: swap(m.teamA), teamB: swap(m.teamB) } : m)),
      benched: round.benched.filter((id) => !sub.includes(id)),
    }
  })
  return { ...tournament, rounds }
}

// The choices for removing a team, for the organiser to see before confirming.
export function howLongAfterRemoveTeam(tournament: Tournament, team: number): HowLongChoices {
  return howLongChoices(withoutTeamInKeptRounds(tournament, team), withTeamLeft(tournament, team, true))
}

// A copy where both players of a team have left: their scored games stay
// and they play no more. The rounds up to the last one with a score are
// kept, with another team in their unscored match there; the rest are made
// again without them. Call only once removeTeamProblems() is empty.
export function removeTeam(tournament: Tournament, team: number, howLong: HowLong, scaleUp: boolean, rng?: Rng): Tournament {
  return rebuild(withoutTeamInKeptRounds(tournament, team, rng), withTeamLeft(tournament, team, scaleUp), howLong, rng)
}

// How many of `before`'s scores are gone in `after` because their match was
// made again with other players: another organiser changed the players just
// as this phone scored it. That score has to be entered again.
export function scoresMadeAgain(before: Tournament, after: Tournament): number {
  const teams = (m: { teamA: PlayerId[]; teamB: PlayerId[] }) => [...m.teamA, ...m.teamB].join()
  return before.rounds.flatMap((round, r) =>
    round.matches.filter((m) => {
      const now = after.rounds[r]?.matches.find((n) => n.court === m.court)
      return m.score !== null && (!now || (now.score === null && teams(now) !== teams(m)))
    }),
  ).length
}

// The pre-filled name: what kind of game it is and the day it's played,
// kept short, in the phone's language and date order ("Match, Sun 4 Oct").
export function defaultGameName(kind: SavedEvent["kind"] | "teams", date: Date, locale?: string): string {
  const what = kind === "match" ? "Match" : kind === "teams" ? "Team Americano" : "Americano"
  return `${what}, ${date.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })}`
}
