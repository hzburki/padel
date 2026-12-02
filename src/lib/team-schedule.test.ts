import { describe, expect, it } from "vitest"
import type { Rng } from "./bench"
import { continueTeamSchedule, generateTeamSchedule, suggestedTeamRounds } from "./team-schedule"
import type { Round, Team } from "./types"

// Teams of players p1 & p2, p3 & p4, …
const teamsOf = (n: number): Team[] => Array.from({ length: n }, (_, i) => [`p${2 * i + 1}`, `p${2 * i + 2}`])

// Deterministic stand-in for Math.random so tie-breaks are repeatable
// (mulberry32: small consecutive seeds still give unrelated sequences).
function seededRng(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

const name = (team: readonly string[]) => team.join("&")
const meeting = (a: readonly string[], b: readonly string[]) => [name(a), name(b)].sort().join(" v ")

// How often each two teams met in these rounds.
function meetings(rounds: Round[]): Map<string, number> {
  const met = new Map<string, number>()
  for (const { matches } of rounds) {
    for (const { teamA, teamB } of matches) met.set(meeting(teamA, teamB), (met.get(meeting(teamA, teamB)) ?? 0) + 1)
  }
  return met
}

function gamesByTeam(teams: Team[], rounds: Round[]): number[] {
  const played = rounds.flatMap((r) => r.matches.flatMap((m) => [name(m.teamA), name(m.teamB)]))
  return teams.map((t) => played.filter((n) => n === name(t)).length)
}

const CASES = [3, 4, 5, 6, 7].flatMap((teams) => [1, 2, 3].map((courts) => ({ teams, courts })))

describe("suggestedTeamRounds", () => {
  it("suggests one round robin when it ends with every team on the same number of games", () => {
    expect(suggestedTeamRounds(4, 2)).toBe(3)
    expect(suggestedTeamRounds(5, 2)).toBe(5)
    expect(suggestedTeamRounds(3, 1)).toBe(3)
    expect(suggestedTeamRounds(7, 3)).toBe(7)
  })

  it("rounds up so every team ends on the same number of games", () => {
    // 15 meetings at 2 a round is 8 rounds, but 6 teams level up only every 3 rounds.
    expect(suggestedTeamRounds(6, 2)).toBe(9)
  })

  it("suggests rounds so every team ends on the same number of games", () => {
    for (const { teams, courts } of CASES) {
      const rounds = generateTeamSchedule(teamsOf(teams), courts, suggestedTeamRounds(teams, courts), seededRng(teams + courts))
      expect(new Set(gamesByTeam(teamsOf(teams), rounds)).size).toBe(1)
    }
  })
})

describe("generateTeamSchedule", () => {
  it("makes the schedule for 24 teams on 6 courts in under a second", () => {
    // Setup waits on this; a phone is several times slower than a laptop.
    const started = performance.now()
    generateTeamSchedule(teamsOf(24), 6, suggestedTeamRounds(24, 6), seededRng(1))
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it("every team meets every other team once in one round robin of 4 teams on 2 courts", () => {
    for (let seed = 0; seed < 20; seed++) {
      const met = meetings(generateTeamSchedule(teamsOf(4), 2, 3, seededRng(seed)))
      expect(met.size).toBe(6)
      expect([...met.values()].every((n) => n === 1)).toBe(true)
    }
  })

  it("every team meets every other team once when one round robin fills the suggested rounds", () => {
    for (const teams of [3, 4, 5, 7]) {
      for (const courts of [1, 2, 3]) {
        const roundCount = suggestedTeamRounds(teams, courts)
        if (roundCount * Math.min(courts, Math.floor(teams / 2)) !== (teams * (teams - 1)) / 2) continue
        for (let seed = 0; seed < 10; seed++) {
          const met = meetings(generateTeamSchedule(teamsOf(teams), courts, roundCount, seededRng(seed)))
          expect(met.size).toBe((teams * (teams - 1)) / 2)
          expect([...met.values()].every((n) => n === 1)).toBe(true)
        }
      }
    }
  })

  it("every team meets every other team at least once in the suggested rounds", () => {
    for (const { teams, courts } of CASES) {
      for (let seed = 0; seed < 5; seed++) {
        const rounds = generateTeamSchedule(teamsOf(teams), courts, suggestedTeamRounds(teams, courts), seededRng(seed))
        expect(meetings(rounds).size).toBe((teams * (teams - 1)) / 2)
      }
    }
  })

  it("a match is always one team against another", () => {
    const teams = teamsOf(6)
    const names = new Set(teams.map(name))
    for (const { matches } of generateTeamSchedule(teams, 2, 9, seededRng(1))) {
      for (const { teamA, teamB } of matches) {
        expect(names.has(name(teamA))).toBe(true)
        expect(names.has(name(teamB))).toBe(true)
        expect(name(teamA)).not.toBe(name(teamB))
      }
    }
  })

  it("uses min(courts, floor(teams / 2)) courts every round, numbered from 1", () => {
    for (const { teams, courts } of CASES) {
      for (const round of generateTeamSchedule(teamsOf(teams), courts, 4, seededRng(teams))) {
        const used = Math.min(courts, Math.floor(teams / 2))
        expect(round.matches.map((m) => m.court)).toEqual(Array.from({ length: used }, (_, i) => i + 1))
      }
    }
  })

  it("sits out the team with the most games when 5 teams play on 2 courts, both partners together", () => {
    const teams = teamsOf(5)
    const rounds = generateTeamSchedule(teams, 2, 5, seededRng(3))
    for (const round of rounds) {
      expect(round.benched).toHaveLength(2)
      expect(teams.some((t) => name(t) === name(round.benched))).toBe(true)
    }
    // Each sits out once in 5 rounds.
    expect(new Set(rounds.map((r) => name(r.benched))).size).toBe(5)
  })

  it("keeps max(games) - min(games) <= 1 among teams after every round", () => {
    for (const { teams, courts } of CASES) {
      const rounds = generateTeamSchedule(teamsOf(teams), courts, 12, seededRng(teams * 10 + courts))
      for (let r = 1; r <= rounds.length; r++) {
        const games = gamesByTeam(teamsOf(teams), rounds.slice(0, r))
        expect(Math.max(...games) - Math.min(...games)).toBeLessThanOrEqual(1)
      }
    }
  })

  it("lists every player in each round once, playing or sitting out", () => {
    const teams = teamsOf(7)
    for (const round of generateTeamSchedule(teams, 2, 7, seededRng(2))) {
      const everyone = [...round.matches.flatMap((m) => [...m.teamA, ...m.teamB]), ...round.benched]
      expect(everyone.sort()).toEqual(teams.flat().sort())
    }
  })

  it("makes as many rounds as asked, none scored", () => {
    const rounds = generateTeamSchedule(teamsOf(4), 1, 5, seededRng(0))
    expect(rounds).toHaveLength(5)
    expect(rounds.every((r) => r.matches.every((m) => m.score === null))).toBe(true)
  })
})

describe("continueTeamSchedule", () => {
  it("counts the meetings in the kept rounds as already played", () => {
    const teams = teamsOf(4)
    const kept = generateTeamSchedule(teams, 2, 1, seededRng(1))
    for (let seed = 0; seed < 10; seed++) {
      const rest = continueTeamSchedule(kept, teams, new Map(), 2, 2, seededRng(seed))
      const met = meetings([...kept, ...rest])
      expect(met.size).toBe(6)
      expect([...met.values()].every((n) => n === 1)).toBe(true)
    }
  })

  it("sits out first the teams that count as having the most games", () => {
    const teams = teamsOf(3)
    // Team p1 & p2 counts as 2 games, the others as 1: it sits out.
    const games = new Map([
      ["p1", 2],
      ["p3", 1],
      ["p5", 1],
    ])
    const [round] = continueTeamSchedule([], teams, games, 1, 1, seededRng(0))
    expect(round.benched).toEqual(["p1", "p2"])
  })

  it("makes only the new rounds, for the teams given", () => {
    const rest = continueTeamSchedule(generateTeamSchedule(teamsOf(5), 2, 2, seededRng(0)), teamsOf(4), new Map(), 2, 3, seededRng(0))
    expect(rest).toHaveLength(3)
    expect(rest.flatMap((r) => r.matches.flatMap((m) => [...m.teamA, ...m.teamB]))).not.toContain("p9")
  })
})
