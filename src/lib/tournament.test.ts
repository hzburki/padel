import { describe, expect, it } from "vitest"
import { countGamesPlayed, gamesCounted, type Rng } from "./bench"
import { fromOnline, toOnline } from "./online-game"
import { shownStandings } from "./standings"
import type { Tournament } from "./types"
import {
  addPlayer,
  addPlayerProblems,
  addTeam,
  addTeamProblems,
  removeTeam,
  removeTeamProblems,
  howLongAfterAddTeam,
  howLongAfterRemoveTeam,
  capitaliseFirst,
  cleanPlayerNames,
  clearSlot,
  createTeamTournament,
  createTournament,
  fillSlot,
  fitTeams,
  randomTeams,
  teamSetupProblems,
  unteamed,
  currentRoundIndex,
  defaultGameName,
  firstOpenRound,
  isTeamGame,
  maxCourts,
  previousSetup,
  removePlayer,
  removePlayerProblems,
  renameProblems,
  repeatedNames,
  howLongAfterAdd,
  howLongAfterRemove,
  renameTournament,
  scoresMadeAgain,
  setScore,
  setupProblems,
  sittingOut,
  unscoredMatchCount,
  type SetupInput,
} from "./tournament"

const valid: SetupInput = {
  name: "Friday padel",
  playerNames: ["Ana", "Ben", "Cai", "Dee", "Eli"],
  courts: 1,
  target: 16,
  scoringMode: "total",
  roundCount: 5,
}

function counter() {
  let n = 0
  return () => `id${++n}`
}

describe("cleanPlayerNames", () => {
  it("trims names and drops empty rows", () => {
    expect(cleanPlayerNames([" Ana ", "", "  ", "Ben"])).toEqual(["Ana", "Ben"])
  })

  it("makes the first letter upper case and leaves the rest as typed", () => {
    expect(cleanPlayerNames(["ana", "  ben", "mcKay", "élodie", "de Vries"])).toEqual([
      "Ana",
      "Ben",
      "McKay",
      "Élodie",
      "De Vries",
    ])
  })
})

describe("capitaliseFirst", () => {
  it("makes the first letter upper case as soon as it is typed", () => {
    expect(capitaliseFirst("a")).toBe("A")
    expect(capitaliseFirst("ali")).toBe("Ali")
  })

  it("keeps a space at the end, so a second word can still be typed", () => {
    expect(capitaliseFirst("de ")).toBe("De ")
  })

  it("drops spaces typed before the name", () => {
    expect(capitaliseFirst(" ali")).toBe("Ali")
  })

  it("leaves an empty field empty", () => {
    expect(capitaliseFirst("")).toBe("")
  })
})

describe("maxCourts", () => {
  it("allows one court per four players", () => {
    expect(maxCourts(9)).toBe(2)
    expect(maxCourts(12)).toBe(3)
  })

  it("always allows at least one court, even before 4 players are entered", () => {
    expect(maxCourts(0)).toBe(1)
    expect(maxCourts(3)).toBe(1)
  })
})

describe("setupProblems", () => {
  it("finds nothing wrong with a complete setup", () => {
    expect(setupProblems(valid)).toEqual([])
  })

  it("asks for more players when fewer than 4 are entered, ignoring blank rows", () => {
    expect(setupProblems({ ...valid, playerNames: ["Ana", "Ben", "", " "] })).toEqual([
      "Add 2 more players. A match needs 4.",
    ])
  })

  it("rejects two players with the same name, ignoring case and spaces", () => {
    const problems = setupProblems({ ...valid, playerNames: ["Ana", "Ben", "Cai", " ana"] })
    expect(problems).toEqual(["Two players are called Ana. Give them different names."])
  })

  it("rejects more courts than the players can fill", () => {
    expect(setupProblems({ ...valid, courts: 2 })).toEqual(["Use 1 court. 8 players are needed for 2."])
    const nine = ["Ana", "Ben", "Cai", "Dee", "Eli", "Fin", "Gus", "Hal", "Ivy"]
    expect(setupProblems({ ...valid, playerNames: nine, courts: 3 })).toEqual(["Pick between 1 and 2 courts."])
  })

  it("rejects a point target outside 8 to 32", () => {
    expect(setupProblems({ ...valid, target: 40 })).toEqual(["Pick a point target from 8 to 32."])
  })

  it("rejects zero rounds", () => {
    expect(setupProblems({ ...valid, roundCount: 0 })).toEqual(["Pick between 1 and 99 rounds."])
  })

  it("asks for a tournament name", () => {
    expect(setupProblems({ ...valid, name: "  " })).toEqual(["Give the tournament a name."])
  })
})

describe("repeatedNames", () => {
  it("marks nobody when every name is different", () => {
    expect(repeatedNames(["Ana", "Ben", "Cai"])).toEqual(new Set())
  })

  it("marks the second of two players with the same name, not the first", () => {
    expect(repeatedNames(["Ana", "Ben", "Ana"])).toEqual(new Set([2]))
  })

  it("treats names as the same whatever their case or the spaces around them", () => {
    expect(repeatedNames(["Ana", " ana ", "ANA"])).toEqual(new Set([1, 2]))
  })

  it("never marks an empty field", () => {
    expect(repeatedNames(["", "Ana", " ", ""])).toEqual(new Set())
  })
})

describe("isTeamGame", () => {
  const t = createTournament(valid, { now: 1000, newId: counter() })

  it("is a team game when its players have teams", () => {
    expect(isTeamGame({ ...t, players: t.players.map((p, i) => ({ ...p, team: Math.floor(i / 2) + 1 })) })).toBe(true)
  })

  it("is not a team game when no player has a team", () => {
    expect(isTeamGame(t)).toBe(false)
  })
})

describe("createTournament", () => {
  const t = createTournament(valid, { now: 1000, newId: counter() })

  it("stores the setup as a version 4 americano tournament that isn't finished", () => {
    expect(t).toMatchObject({
      version: 4,
      kind: "americano",
      name: "Friday padel",
      createdAt: 1000,
      scoringMode: "total",
      target: 16,
      courts: 1,
      finished: false,
    })
  })

  it("gives every player their own id", () => {
    const ids = t.players.map((p) => p.id)
    expect(new Set(ids).size).toBe(5)
    expect(ids).not.toContain(t.id)
  })

  it("generates the whole schedule up front with the chosen number of rounds", () => {
    expect(t.rounds).toHaveLength(5)
    expect(t.rounds.every((r) => r.matches.length === 1 && r.benched.length === 1)).toBe(true)
  })
})

describe("team slots", () => {
  const six = ["Ana", "Ben", "Cai", "Dee", "Eli", "Fay"]

  it("random teams put every player in a slot, two to a team", () => {
    const teams = randomTeams(six, () => 0.3)
    expect(teams).toHaveLength(3)
    expect(teams.flat().sort()).toEqual([...six].sort())
  })

  it("random teams pair players differently for a different shuffle", () => {
    const draws = new Set([0.1, 0.5, 0.9].map((n) => JSON.stringify(randomTeams(six, () => n))))
    expect(draws.size).toBeGreaterThan(1)
  })

  it("a removed name leaves its slot empty", () => {
    const teams = fitTeams(
      [
        ["Ana", "Ben"],
        ["Cai", "Dee"],
      ],
      ["Ana", "Ben", "Cai"],
    )
    expect(teams).toEqual([
      ["Ana", "Ben"],
      ["Cai", null],
    ])
  })

  it("a new name is in no team, and gets an empty team once it needs one", () => {
    const teams = fitTeams([["Ana", "Ben"]], ["Ana", "Ben", "Cai"])
    expect(teams).toEqual([
      ["Ana", "Ben"],
      [null, null],
    ])
    expect(unteamed(teams, ["Ana", "Ben", "Cai"])).toEqual(["Cai"])
  })

  it("drops an empty team first when there are fewer players", () => {
    const teams = fitTeams(
      [
        [null, null],
        ["Cai", "Dee"],
        ["Eli", null],
      ],
      ["Cai", "Dee", "Eli"],
    )
    expect(teams).toEqual([
      ["Cai", "Dee"],
      ["Eli", null],
    ])
  })

  it("lists only the players in no team, in the order they were entered", () => {
    expect(unteamed([["Cai", null], [null, "Ana"]], ["Ana", "Ben", "Cai", "Dee"])).toEqual(["Ben", "Dee"])
  })

  it("× takes a player out of their team", () => {
    expect(clearSlot([["Ana", "Ben"]], 0, 1)).toEqual([["Ana", null]])
  })

  it("puts a player in an empty slot", () => {
    expect(fillSlot([["Ana", null]], 0, 1, "Ben")).toEqual([["Ana", "Ben"]])
  })

  it("won't put a player already in a team into another", () => {
    const teams: [string | null, string | null][] = [
      ["Ana", null],
      [null, null],
    ]
    expect(fillSlot(teams, 1, 0, "Ana")).toBe(teams)
  })

  it("won't put a player in a slot that is taken", () => {
    const teams: [string | null, string | null][] = [["Ana", "Ben"]]
    expect(fillSlot(teams, 0, 1, "Cai")).toBe(teams)
  })
})

describe("teamSetupProblems", () => {
  const four = { ...valid, playerNames: ["Ana", "Ben", "Cai", "Dee"], roundCount: 3 }
  const paired: [string | null, string | null][] = [
    ["Ana", "Ben"],
    ["Cai", "Dee"],
  ]

  it("has no problem when every player is in a team", () => {
    expect(teamSetupProblems(four, paired)).toEqual([])
  })

  it("won't start with an odd number of players", () => {
    const five = { ...four, playerNames: [...four.playerNames, "Eli"] }
    expect(teamSetupProblems(five, [...paired, ["Eli", null]])).toEqual(["Add or remove a player. Teams are 2 each."])
  })

  it("won't start with 7 or 13 players, even with every slot filled that can be", () => {
    for (const count of [7, 13]) {
      const names = Array.from({ length: count }, (_, i) => `P${i + 1}`)
      const slots: [string | null, string | null][] = Array.from({ length: Math.ceil(count / 2) }, (_, i) => [
        names[2 * i],
        names[2 * i + 1] ?? null,
      ])
      expect(teamSetupProblems({ ...four, playerNames: names }, slots)).toEqual(["Add or remove a player. Teams are 2 each."])
    }
  })

  it("won't start until every player is in a team", () => {
    expect(teamSetupProblems(four, [["Ana", "Ben"], ["Cai", null]])).toEqual(["Put every player in a team."])
    expect(teamSetupProblems(four, null)).toEqual(["Put every player in a team."])
  })

  it("still asks for the Americano setup first", () => {
    expect(teamSetupProblems({ ...four, name: "" }, paired)[0]).toBe("Give the tournament a name.")
  })
})

describe("createTeamTournament", () => {
  const input = { ...valid, playerNames: ["Ana", "Ben", "Cai", "Dee", "Eli", "Fay"], courts: 1, roundCount: 3 }
  const teams: [string, string][] = [
    ["Cai", "Ana"],
    ["Ben", "Fay"],
    ["Dee", "Eli"],
  ]
  const t = createTeamTournament(input, teams, { now: 1000, newId: counter(), rng: () => 0.5 })

  it("numbers the teams 1, 2, 3 in the order of the cards, both partners sharing it", () => {
    expect(t.players.map((p) => [p.name, p.team])).toEqual([
      ["Cai", 1],
      ["Ana", 1],
      ["Ben", 2],
      ["Fay", 2],
      ["Dee", 3],
      ["Eli", 3],
    ])
    expect(isTeamGame(t)).toBe(true)
  })

  it("makes the team schedule: every match is one team against another", () => {
    const byId = new Map(t.players.map((p) => [p.id, p.team]))
    expect(t.rounds).toHaveLength(3)
    for (const { matches, benched } of t.rounds) {
      expect(matches).toHaveLength(1)
      for (const { teamA, teamB } of matches) {
        expect(byId.get(teamA[0])).toBe(byId.get(teamA[1]))
        expect(byId.get(teamB[0])).toBe(byId.get(teamB[1]))
      }
      expect(byId.get(benched[0])).toBe(byId.get(benched[1]))
    }
  })

  it("stores the setup like an Americano", () => {
    expect(t).toMatchObject({ version: 4, kind: "americano", createdAt: 1000, courts: 1, target: 16, finished: false })
  })
})

describe("previousSetup", () => {
  it("carries over the players' names, the courts, the target and the scoring mode, in order", () => {
    const t = createTournament(
      {
        ...valid,
        playerNames: [...valid.playerNames, "Fay", "Gus", "Hal"],
        courts: 2,
        target: 21,
        scoringMode: "firstTo",
      },
      { now: 1000, newId: counter() },
    )
    expect(previousSetup(t)).toEqual({
      playerNames: ["Ana", "Ben", "Cai", "Dee", "Eli", "Fay", "Gus", "Hal"],
      courts: 2,
      target: 21,
      scoringMode: "firstTo",
    })
  })
})

describe("previousSetup after players left", () => {
  it("leaves out players who left", () => {
    const t = createTournament({ ...valid, playerNames: [...valid.playerNames, "Fay"] }, { now: 0, newId: counter() })
    const left = removePlayer(t, t.players[1].id, "sameTime", true)
    expect(previousSetup(left).playerNames).toEqual(["Ana", "Cai", "Dee", "Eli", "Fay"])
  })
})

describe("currentRoundIndex", () => {
  const t = createTournament({ ...valid, roundCount: 3 }, { now: 0, newId: counter() })

  it("is the first round before any score is entered", () => {
    expect(currentRoundIndex(t)).toBe(0)
  })

  it("moves on once every match in a round has a score", () => {
    const played = structuredClone(t)
    played.rounds[0].matches[0].score = { a: 10, b: 6 }
    expect(currentRoundIndex(played)).toBe(1)
  })

  it("equals the number of rounds once everything is scored", () => {
    const played = structuredClone(t)
    for (const r of played.rounds) for (const m of r.matches) m.score = { a: 8, b: 8 }
    expect(currentRoundIndex(played)).toBe(3)
  })
})

describe("setScore", () => {
  const t = createTournament({ ...valid, roundCount: 2 }, { now: 0, newId: counter() })

  it("sets the score of one match and leaves every other match alone", () => {
    const next = setScore(t, 1, 1, { a: 9, b: 7 })
    expect(next.rounds[1].matches[0].score).toEqual({ a: 9, b: 7 })
    expect(next.rounds[0].matches[0].score).toBeNull()
  })

  it("does not change the tournament it was given", () => {
    setScore(t, 0, 1, { a: 9, b: 7 })
    expect(t.rounds[0].matches[0].score).toBeNull()
  })

  it("clears a score when given null", () => {
    const scored = setScore(t, 0, 1, { a: 9, b: 7 })
    expect(setScore(scored, 0, 1, null).rounds[0].matches[0].score).toBeNull()
  })
})

describe("unscoredMatchCount", () => {
  it("counts the matches still waiting for a score", () => {
    const t = createTournament({ ...valid, roundCount: 3 }, { now: 0, newId: counter() })
    expect(unscoredMatchCount(t)).toBe(3)
    expect(unscoredMatchCount(setScore(t, 0, 1, { a: 10, b: 6 }))).toBe(2)
  })
})

describe("renaming", () => {
  const t = createTournament({ ...valid, roundCount: 2 }, { now: 0, newId: counter() })
  const names = t.players.map((p) => p.name) // Ana, Ben, Cai, Dee, Eli

  it("changes the tournament name and player names", () => {
    const next = renameTournament(t, "Club night", ["Anna", ...names.slice(1)])
    expect(next.name).toBe("Club night")
    expect(next.players[0].name).toBe("Anna")
  })

  it("keeps player ids, so the schedule and scores stay with the same people", () => {
    const next = renameTournament(t, t.name, ["Anna", ...names.slice(1)])
    expect(next.players.map((p) => p.id)).toEqual(t.players.map((p) => p.id))
    expect(next.rounds).toBe(t.rounds)
  })

  it("trims spaces from new names", () => {
    expect(renameTournament(t, "  Club night ", [" Anna ", ...names.slice(1)]).players[0].name).toBe("Anna")
  })

  it("makes the first letter of a renamed player upper case", () => {
    expect(renameTournament(t, t.name, ["anna", ...names.slice(1)]).players[0].name).toBe("Anna")
  })

  it("rejects a blank tournament name", () => {
    expect(renameProblems(t, " ", names)).toEqual(["Give the tournament a name."])
  })

  it("rejects a blank player name", () => {
    expect(renameProblems(t, t.name, ["", ...names.slice(1)])).toEqual(["Every player needs a name."])
  })

  it("rejects two players with the same name", () => {
    expect(renameProblems(t, t.name, ["Ben", ...names.slice(1)])).toEqual([
      "Two players are called Ben. Give them different names.",
    ])
  })

  it("lets a player still in share a name with a player who left", () => {
    const left = removePlayer(t, t.players[0].id, "sameTime", true)
    expect(renameProblems(left, t.name, ["Ben", ...names.slice(1)])).toEqual([])
  })

  describe("once the tournament is finished", () => {
    const finished = { ...t, finished: true }

    it("still lets the tournament name change", () => {
      expect(renameTournament(finished, "Club night", names).name).toBe("Club night")
    })

    it("keeps player names as they were", () => {
      const next = renameTournament(finished, finished.name, ["Anna", ...names.slice(1)])
      expect(next.players[0].name).toBe("Ana")
    })

    it("doesn't complain about player names it will ignore", () => {
      expect(renameProblems(finished, finished.name, ["", "", "", "", ""])).toEqual([])
    })
  })
})

describe("defaultGameName", () => {
  const sunday = new Date(2026, 9, 4) // 4 October 2026

  it("names a tournament Americano with the short day and date", () => {
    expect(defaultGameName("americano", sunday, "en-GB")).toBe("Americano, Sun 4 Oct")
  })

  it("names a match Match with the short day and date", () => {
    expect(defaultGameName("match", sunday, "en-GB")).toBe("Match, Sun 4 Oct")
  })

  it("names a Team Americano Team Americano", () => {
    expect(defaultGameName("teams", sunday, "en-GB")).toBe("Team Americano, Sun 4 Oct")
  })

  it("follows the phone's date order", () => {
    expect(defaultGameName("match", sunday, "en-US")).toBe("Match, Sun, Oct 4")
  })
})

describe("sittingOut", () => {
  it("lists each player sitting out by name in an Americano", () => {
    const players = [
      { id: "p1", name: "Ana" },
      { id: "p2", name: "Ben" },
    ]
    expect(sittingOut(["p2", "p1"], players)).toEqual(["Ben", "Ana"])
  })

  it("lists each team sitting out by both partners' names in a Team Americano", () => {
    const players = [
      { id: "p1", name: "Ana", team: 1 },
      { id: "p2", name: "Ben", team: 1 },
      { id: "p3", name: "Cai", team: 2 },
      { id: "p4", name: "Dee", team: 2 },
    ]
    expect(sittingOut(["p4", "p1", "p3", "p2"], players)).toEqual(["Cai & Dee", "Ana & Ben"])
  })
})

// A tournament of `players` on `courts` with the first `scored` rounds scored.
function playing(players: number, courts: number, roundCount: number, scored: number): Tournament {
  const names = ["Ana", "Ben", "Cai", "Dee", "Eli", "Fay", "Gus", "Hal", "Ivy", "Jo"].slice(0, players)
  const t = createTournament({ ...valid, playerNames: names, courts, roundCount }, { now: 0, newId: counter() })
  for (const round of t.rounds.slice(0, scored)) for (const m of round.matches) m.score = { a: 10, b: 6 }
  return t
}
const placed = (t: Tournament, r: number) => t.rounds[r].matches.flatMap((m) => [...m.teamA, ...m.teamB])

describe("firstOpenRound", () => {
  it("is the round after the last one with any score", () => {
    const t = playing(8, 2, 7, 3)
    expect(firstOpenRound(t)).toBe(3)
    t.rounds[3].matches[0].score = { a: 8, b: 8 }
    expect(firstOpenRound(t)).toBe(4)
  })

  it("is the first round before any score", () => {
    expect(firstOpenRound(playing(8, 2, 7, 0))).toBe(0)
  })
})

describe("adding a player", () => {
  // Ids that can't clash with the ones createTournament gave out.
  function ids() {
    let n = 0
    return () => `new${++n}`
  }

  it("keeps every round that has a score when a player is added", () => {
    const t = playing(8, 2, 7, 3)
    expect(addPlayer(t, "Ivy", "sameMatches", { newId: ids() }).rounds.slice(0, 3)).toEqual(t.rounds.slice(0, 3))
  })

  it("rebuilds from the round after a partly scored round", () => {
    const t = playing(8, 2, 7, 3)
    t.rounds[3].matches[0].score = { a: 10, b: 6 }
    const added = addPlayer(t, "Ivy", "sameMatches", { newId: ids() })
    expect(added.rounds.slice(0, 4)).toEqual(t.rounds.slice(0, 4))
    expect(added.players.at(-1)?.joinedAt).toBe(4)
  })

  it("plays the new player only in rebuilt rounds", () => {
    const added = addPlayer(playing(8, 2, 7, 3), "ivy", "sameMatches", { newId: ids() })
    expect(added.players.at(-1)).toEqual({ id: "new1", name: "Ivy", joinedAt: 3 })
    for (let r = 0; r < 3; r++) expect(placed(added, r)).not.toContain("new1")
    expect([3, 4, 5, 6, 7].flatMap((r) => [...placed(added, r), ...added.rounds[r].benched])).toContain("new1")
  })

  it("adds a round with Same matches when a ninth player joins 8 on 2 courts", () => {
    expect(addPlayer(playing(8, 2, 7, 3), "Ivy", "sameMatches", { newId: ids() }).rounds).toHaveLength(3 + 5)
  })

  it("keeps the rounds left with Same time", () => {
    expect(addPlayer(playing(8, 2, 7, 3), "Ivy", "sameTime", { newId: ids() }).rounds).toHaveLength(7)
  })

  it("says Same time leaves some with fewer matches when a 6th player joins 5 on 1 court, and Same matches doesn't", () => {
    const choices = howLongAfterAdd(playing(5, 1, 5, 1))
    expect(choices.sameTime.even).toBe(false)
    expect(choices.sameMatches.even).toBe(true)
  })

  it("shows the same rounds left as it makes", () => {
    const t = playing(8, 2, 7, 3)
    for (const howLong of ["sameTime", "sameMatches"] as const) {
      expect(howLongAfterAdd(t)[howLong].rounds).toBe(addPlayer(t, "Ivy", howLong, { newId: ids() }).rounds.length - 3)
    }
  })

  it("has a joiner sit out as often as the others", () => {
    const added = addPlayer(playing(8, 2, 7, 3), "Ivy", "sameMatches", { newId: ids() })
    const games = countGamesPlayed(added.players.map((p) => p.id), added.rounds.slice(3))
    expect(Math.max(...games.values()) - Math.min(...games.values())).toBeLessThanOrEqual(1)
  })

  it("starts a joiner's rounds with nobody else's scores", () => {
    const added = addPlayer(playing(8, 2, 7, 3), "Ivy", "sameMatches", { newId: ids() })
    expect(added.rounds.slice(3).flatMap((r) => r.matches).every((m) => m.score === null)).toBe(true)
  })

  it("won't add a player once the tournament is finished", () => {
    expect(addPlayerProblems({ ...playing(8, 2, 7, 7), finished: true }, "Ivy")).toEqual(["The tournament is finished."])
  })

  it("won't add a player once every round is scored", () => {
    expect(addPlayerProblems(playing(8, 2, 7, 7), "Ivy")).toEqual(["All rounds are played. Finish the tournament."])
  })

  it("won't add a player once the last round has a score", () => {
    const t = playing(8, 2, 7, 6)
    t.rounds[6].matches[0].score = { a: 10, b: 6 }
    expect(addPlayerProblems(t, "Ivy")).toEqual(["All rounds are played. Finish the tournament."])
  })

  it("adds a player on a friend's copy too: an added organiser's copy is a friend's", () => {
    expect(addPlayerProblems({ ...playing(8, 2, 7, 3), shared: true }, "Ivy")).toEqual([])
  })

  it("needs a name", () => {
    expect(addPlayerProblems(playing(8, 2, 7, 3), "  ")).toEqual(["Type a name."])
  })

  it("won't take the name of a player already in, ignoring case", () => {
    expect(addPlayerProblems(playing(8, 2, 7, 3), "ana")).toEqual([
      "Ana is taken in this tournament. Pick another name.",
    ])
  })

  it("takes the name of a player who left, as the two never play at the same time", () => {
    const t = playing(8, 2, 7, 3)
    const left = removePlayer(t, t.players[0].id, "sameTime", true)
    expect(addPlayerProblems(left, "Ana")).toEqual([])
  })
})

describe("scoresMadeAgain", () => {
  it("counts a score whose match came back with other players and no score", () => {
    const scored = setScore(playing(8, 2, 7, 0), 0, 1, { a: 10, b: 6 })
    const remade = playing(8, 2, 7, 0)
    remade.rounds[0].matches[0] = { ...remade.rounds[0].matches[0], teamA: remade.rounds[0].matches[0].teamB, teamB: remade.rounds[0].matches[0].teamA }
    expect(scoresMadeAgain(scored, remade)).toBe(1)
  })

  it("doesn't count a score someone cleared: the match is the same", () => {
    const scored = setScore(playing(8, 2, 7, 0), 0, 1, { a: 10, b: 6 })
    expect(scoresMadeAgain(scored, setScore(scored, 0, 1, null))).toBe(0)
  })

  it("doesn't count the scores a player change keeps", () => {
    const t = playing(8, 2, 7, 3)
    const after = addPlayer(t, "Ivy", "sameMatches", { newId: () => "new1" })
    expect(scoresMadeAgain(t, after)).toBe(0)
  })
})

describe("removing a player", () => {
  it("keeps every round that has a score, and the leaver's games in them", () => {
    const t = playing(8, 2, 7, 3)
    expect(removePlayer(t, t.players[0].id, "sameMatches", true).rounds.slice(0, 3)).toEqual(t.rounds.slice(0, 3))
  })

  it("never places a player who left in a rebuilt round", () => {
    const t = playing(9, 2, 9, 3)
    const id = t.players[0].id
    const removed = removePlayer(t, id, "sameMatches", true)
    for (let r = 3; r < removed.rounds.length; r++) {
      expect([...placed(removed, r), ...removed.rounds[r].benched]).not.toContain(id)
    }
  })

  it("stores whether the leaver's points are scaled up", () => {
    const t = playing(8, 2, 7, 3)
    expect(removePlayer(t, t.players[0].id, "sameMatches", false).players[0].left).toEqual({ scaleUp: false })
    expect(removePlayer(t, t.players[0].id, "sameMatches", true).players[0].left).toEqual({ scaleUp: true })
  })

  it("takes a round away with Same matches when 6 on 1 court drop to 5", () => {
    const t = playing(6, 1, 9, 3)
    expect(removePlayer(t, t.players[0].id, "sameMatches", true).rounds).toHaveLength(3 + 5)
  })

  it("adds rounds with Same matches when 8 on 2 courts drop to 7 on 1", () => {
    const t = playing(8, 2, 7, 3)
    expect(removePlayer(t, t.players[0].id, "sameMatches", true).rounds).toHaveLength(3 + 7)
  })

  it("keeps the rounds left with Same time", () => {
    const t = playing(6, 1, 9, 3)
    expect(removePlayer(t, t.players[0].id, "sameTime", true).rounds).toHaveLength(9)
  })

  it("says both choices end even when the player who sat out leaves 4 on 1 court", () => {
    const t = playing(5, 1, 5, 1)
    const choices = howLongAfterRemove(t, t.rounds[0].benched[0])
    expect(choices.sameTime.even).toBe(true)
    expect(choices.sameMatches.even).toBe(true)
  })

  it("says neither choice ends even when a player who played leaves 4 on 1 court: the one who sat out never catches up", () => {
    const t = playing(5, 1, 5, 1)
    const choices = howLongAfterRemove(t, t.rounds[0].matches[0].teamA[0])
    expect(choices.sameTime.even).toBe(false)
    expect(choices.sameMatches.even).toBe(false)
  })

  it("shows the same rounds left as it makes", () => {
    const t = playing(8, 2, 7, 3)
    const id = t.players[0].id
    for (const howLong of ["sameTime", "sameMatches"] as const) {
      expect(howLongAfterRemove(t, id)[howLong].rounds).toBe(removePlayer(t, id, howLong, true).rounds.length - 3)
    }
  })

  it("won't remove a player below 4 still in", () => {
    const t = playing(5, 1, 5, 1)
    const once = removePlayer(t, t.players[0].id, "sameTime", true)
    expect(removePlayerProblems(once)).toEqual(["At least 4 players must stay in."])
  })

  describe("from an unscored match in the partly scored round", () => {
    // 9 players, 2 courts: round 4 has one match scored, one waiting, and one
    // player sitting out.
    function waitingRound() {
      const t = playing(9, 2, 9, 3)
      t.rounds[3].matches[0].score = { a: 10, b: 6 }
      return t
    }

    it("removes them", () => {
      const t = waitingRound()
      expect(removePlayerProblems(t)).toEqual([])
    })

    it("puts the player sitting out in their place, so the other 3 keep their match", () => {
      const t = waitingRound()
      const match = t.rounds[3].matches[1]
      const leaver = match.teamA[0]
      const sub = t.rounds[3].benched[0]
      const after = removePlayer(t, leaver, "sameTime", true).rounds[3]
      expect(after.matches[1]).toEqual({ ...match, teamA: [sub, match.teamA[1]] })
      expect(after.benched).toEqual([])
    })

    it("leaves the scored match in that round as it was", () => {
      const t = waitingRound()
      const after = removePlayer(t, t.rounds[3].matches[1].teamA[0], "sameTime", true)
      expect(after.rounds[3].matches[0]).toEqual(t.rounds[3].matches[0])
    })

    it("puts in the player sitting out with the fewest games", () => {
      // 10 players, 2 courts: two sit out round 4. Give one of them, `fewer`,
      // a game less by swapping them out of an earlier match.
      const t = playing(10, 2, 9, 3)
      t.rounds[3].matches[0].score = { a: 10, b: 6 }
      const games = (id: string) => t.rounds.slice(0, 3).filter((r) => placed({ ...t, rounds: [r] }, 0).includes(id)).length
      const [fewer, more] = [...t.rounds[3].benched].sort((x, y) => games(x) - games(y))
      const earlier = t.rounds.slice(0, 3).find((r) => placed({ ...t, rounds: [r] }, 0).includes(fewer) && r.benched.some((id) => id !== more))!
      const swapIn = earlier.benched.find((id) => id !== more)!
      for (const m of earlier.matches) {
        m.teamA = m.teamA.map((id) => (id === fewer ? swapIn : id)) as typeof m.teamA
        m.teamB = m.teamB.map((id) => (id === fewer ? swapIn : id)) as typeof m.teamB
      }
      earlier.benched = earlier.benched.map((id) => (id === swapIn ? fewer : id))

      const after = removePlayer(t, t.rounds[3].matches[1].teamB[0], "sameTime", true).rounds[3]
      expect(placed({ ...t, rounds: [after] }, 0)).toContain(fewer)
      expect(after.benched).toEqual([more])
    })

    it("drops the match when nobody sits out, and the other 3 sit out instead", () => {
      const t = playing(8, 2, 7, 3)
      t.rounds[3].matches[0].score = { a: 10, b: 6 }
      const match = t.rounds[3].matches[1]
      const [leaver, ...others] = [...match.teamA, ...match.teamB]
      const after = removePlayer(t, leaver, "sameTime", true).rounds[3]
      expect(after.matches).toEqual([t.rounds[3].matches[0]])
      expect([...after.benched].sort()).toEqual([...others].sort())
    })
  })

  it("removes a player who sat out the partly scored round", () => {
    const t = playing(9, 2, 9, 3)
    t.rounds[3].matches[0].score = { a: 10, b: 6 }
    expect(removePlayerProblems(t)).toEqual([])
  })

  it("won't remove a player once every round is scored", () => {
    const t = playing(8, 2, 7, 7)
    expect(removePlayerProblems(t)).toEqual(["All rounds are played. Finish the tournament."])
  })

  it("won't remove a player once the tournament is finished", () => {
    const t = { ...playing(8, 2, 7, 7), finished: true }
    expect(removePlayerProblems(t)).toEqual(["The tournament is finished."])
  })
})

// A Team Americano of `teams` teams on `courts`, the first `scored` rounds scored.
// Players id1, id2 are team 1, id3, id4 team 2, and so on.
function teamPlaying(teams: number, courts: number, roundCount: number, scored: number): Tournament {
  const names = ["Ana", "Ben", "Cai", "Dee", "Eli", "Fay", "Gus", "Hal", "Ivy", "Jo", "Kim", "Lu", "Max", "Ned"].slice(0, 2 * teams)
  const pairs = Array.from({ length: teams }, (_, i) => [names[2 * i], names[2 * i + 1]] as [string, string])
  const t = createTeamTournament({ ...valid, playerNames: names, courts, roundCount }, pairs, { now: 0, newId: counter(), rng: () => 0.5 })
  for (const round of t.rounds.slice(0, scored)) for (const m of round.matches) m.score = { a: 10, b: 6 }
  return t
}

// Each match as two team numbers, and the teams sitting out, for one round.
function teamsIn(t: Tournament, r: number) {
  const team = new Map(t.players.map((p) => [p.id, p.team]))
  return {
    matches: t.rounds[r].matches.map((m) => [team.get(m.teamA[0]), team.get(m.teamB[0])]),
    benched: [...new Set(t.rounds[r].benched.map((id) => team.get(id)))],
  }
}

function newIds() {
  let n = 0
  return () => `new${++n}`
}

describe("adding a team", () => {
  it("keeps every round with a score when a team is added", () => {
    const t = teamPlaying(4, 2, 3, 1)
    expect(addTeam(t, ["Ivy", "Jo"], "sameTime", { newId: newIds() }).rounds.slice(0, 1)).toEqual(t.rounds.slice(0, 1))
  })

  it("numbers the new team after the highest so far, both partners joining at the next open round", () => {
    const added = addTeam(teamPlaying(4, 2, 3, 1), ["ivy", "Jo"], "sameTime", { newId: newIds() })
    expect(added.players.slice(-2)).toEqual([
      { id: "new1", name: "Ivy", joinedAt: 1, team: 5 },
      { id: "new2", name: "Jo", joinedAt: 1, team: 5 },
    ])
  })

  it("never gives a new team a removed team's number", () => {
    const t = teamPlaying(4, 2, 3, 1)
    const removed = removeTeam(t, 4, "sameTime", true)
    const added = addTeam(removed, ["Ivy", "Jo"], "sameTime", { newId: newIds() })
    expect(added.players.at(-1)?.team).toBe(5)
  })

  it("plays the new team in the remade rounds, always as one team", () => {
    const added = addTeam(teamPlaying(4, 2, 3, 1), ["Ivy", "Jo"], "sameTime", { newId: newIds() })
    for (let r = 1; r < added.rounds.length; r++) {
      const { matches, benched } = teamsIn(added, r)
      expect([...matches.flat(), ...benched].sort()).toEqual([1, 2, 3, 4, 5])
      expect(matches.every(([a, b]) => a !== undefined && b !== undefined && a !== b)).toBe(true)
    }
  })

  it("shows the same rounds left as it makes", () => {
    const t = teamPlaying(4, 2, 3, 1)
    for (const howLong of ["sameTime", "sameMatches"] as const) {
      expect(howLongAfterAddTeam(t)[howLong].rounds).toBe(addTeam(t, ["Ivy", "Jo"], howLong, { newId: newIds() }).rounds.length - 1)
    }
  })

  it("asks for both names, different from each other and from everyone still in", () => {
    const t = teamPlaying(3, 1, 3, 1)
    expect(addTeamProblems(t, ["Ivy", " "])).toEqual(["Type both names."])
    expect(addTeamProblems(t, ["Ivy", "ivy"])).toEqual(["Give the two players different names."])
    expect(addTeamProblems(t, ["Ivy", "Ana"])).toEqual(["Ana is taken in this tournament. Pick another name."])
    expect(addTeamProblems(t, ["Ivy", "Jo"])).toEqual([])
  })

  it("won't add a team once every round is scored", () => {
    expect(addTeamProblems(teamPlaying(3, 1, 3, 3), ["Ivy", "Jo"])).toEqual(["All rounds are played. Finish the tournament."])
  })
})

describe("adding one player to a team game", () => {
  it("won't add a single player to a team game", () => {
    expect(addPlayerProblems(teamPlaying(4, 2, 3, 1), "Ivy")).toEqual(["Add a whole team."])
  })
})

describe("removing a team", () => {
  it("won't remove a single player from a team game", () => {
    expect(removePlayerProblems(teamPlaying(4, 2, 3, 1))).toEqual(["Remove the whole team."])
  })

  it("won't remove a team below 2", () => {
    expect(removeTeamProblems(teamPlaying(2, 1, 3, 1))).toEqual(["At least 2 teams must stay in."])
    expect(removeTeamProblems(teamPlaying(3, 1, 3, 1))).toEqual([])
  })

  it("marks both partners as left, with the same points choice", () => {
    const removed = removeTeam(teamPlaying(4, 2, 3, 1), 2, "sameTime", false)
    expect(removed.players.filter((p) => p.left)).toEqual([
      { id: "id3", name: "Cai", team: 2, left: { scaleUp: false } },
      { id: "id4", name: "Dee", team: 2, left: { scaleUp: false } },
    ])
  })

  it("keeps every round with a score, and never places the team in a remade round", () => {
    const t = teamPlaying(5, 2, 5, 2)
    const removed = removeTeam(t, 1, "sameTime", true)
    expect(removed.rounds.slice(0, 2)).toEqual(t.rounds.slice(0, 2))
    for (let r = 2; r < removed.rounds.length; r++) {
      const { matches, benched } = teamsIn(removed, r)
      expect([...matches.flat(), ...benched]).not.toContain(1)
    }
  })

  it("shows the same rounds left as it makes", () => {
    const t = teamPlaying(5, 2, 5, 2)
    for (const howLong of ["sameTime", "sameMatches"] as const) {
      expect(howLongAfterRemoveTeam(t, 3)[howLong].rounds).toBe(removeTeam(t, 3, howLong, true).rounds.length - 2)
    }
  })

  describe("from an unscored match in the partly scored round", () => {
    it("puts the sitting team with the fewest games in a leaving team's unscored match", () => {
      // 5 teams on 2 courts: round 2 has one match scored, one waiting, one team sitting out.
      const t = teamPlaying(5, 2, 5, 1)
      t.rounds[1].matches[0].score = { a: 10, b: 6 }
      const before = teamsIn(t, 1)
      const [leaving, staying] = before.matches[1] as [number, number]
      const sub = before.benched[0]
      const after = teamsIn(removeTeam(t, leaving, "sameTime", true), 1)
      expect(after.matches[1]).toEqual([sub, staying])
      expect(after.benched).toEqual([])
    })

    it("picks the sitting team with fewer games over one with more", () => {
      // 7 teams on 2 courts: in round 3 the team that played twice sits out
      // next to teams that played once.
      const t = teamPlaying(7, 2, 7, 2)
      t.rounds[2].matches[0].score = { a: 10, b: 6 }
      const games = (team: number) => [0, 1].filter((r) => teamsIn(t, r).matches.flat().includes(team)).length
      const sitting = teamsIn(t, 2).benched as number[]
      expect(new Set(sitting.map(games)).size).toBe(2)
      const [leaving, staying] = teamsIn(t, 2).matches[1] as [number, number]
      const after = teamsIn(removeTeam(t, leaving, "sameTime", true), 2)
      const sub = after.matches[1].find((team) => team !== staying)!
      expect(games(sub)).toBe(Math.min(...sitting.map(games)))
      expect(after.benched).toContain(sitting.find((team) => games(team) === 2))
    })

    it("drops a leaving team's unscored match when no team is sitting out", () => {
      // 4 teams on 2 courts: nobody sits out.
      const t = teamPlaying(4, 2, 3, 0)
      t.rounds[0].matches[0].score = { a: 10, b: 6 }
      const [leaving, staying] = teamsIn(t, 0).matches[1] as [number, number]
      const after = removeTeam(t, leaving, "sameTime", true)
      expect(teamsIn(after, 0).matches).toEqual([teamsIn(t, 0).matches[0]])
      expect(teamsIn(after, 0).benched).toEqual([staying])
    })
  })
})

describe("previousSetup of a Team Americano", () => {
  it("play again keeps the same teams", () => {
    expect(previousSetup(teamPlaying(3, 1, 3, 1))).toMatchObject({
      playerNames: ["Ana", "Ben", "Cai", "Dee", "Eli", "Fay"],
      teams: [
        ["Ana", "Ben"],
        ["Cai", "Dee"],
        ["Eli", "Fay"],
      ],
    })
  })

  it("leaves out a team that left, and keeps a team that joined", () => {
    const t = removeTeam(addTeam(teamPlaying(3, 1, 3, 1), ["Ivy", "Jo"], "sameTime", { newId: newIds() }), 2, "sameTime", true)
    expect(previousSetup(t).teams).toEqual([
      ["Ana", "Ben"],
      ["Eli", "Fay"],
      ["Ivy", "Jo"],
    ])
  })

  it("has no teams for a plain Americano", () => {
    expect(previousSetup(playing(4, 1, 3, 1))).not.toHaveProperty("teams")
  })
})

// Deterministic stand-in for Math.random (mulberry32).
function seededRng(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

describe("a Team Americano through any mix of scores, teams joining and teams leaving", () => {
  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")
  const gap = (games: Map<string, number>) => Math.max(...games.values()) - Math.min(...games.values())

  // Every rule a team game must keep after each change, whatever came before.
  function expectTeamRules(t: Tournament, label: string) {
    const team = new Map(t.players.map((p) => [p.id, p.team]))
    const from = firstOpenRound(t)
    const stillIn = t.players.filter((p) => !p.left)
    t.rounds.forEach((round, r) => {
      for (const { teamA, teamB } of round.matches) {
        expect(team.get(teamA[0]), `${label}: partners stay together`).toBe(team.get(teamA[1]))
        expect(team.get(teamB[0]), `${label}: partners stay together`).toBe(team.get(teamB[1]))
        expect(team.get(teamA[0]), `${label}: a team never plays itself`).not.toBe(team.get(teamB[0]))
      }
      const benched = round.benched.map((id) => team.get(id))
      for (const sitting of new Set(benched)) expect(benched.filter((n) => n === sitting), `${label}: partners sit out together`).toHaveLength(2)
      if (r < from) return
      const placed = [...round.matches.flatMap((m) => [...m.teamA, ...m.teamB]), ...round.benched]
      expect(placed.sort(), `${label}: everyone still in is placed once in round ${r}`).toEqual(stillIn.map((p) => p.id).sort())
      expect(round.matches, `${label}: courts in round ${r}`).toHaveLength(Math.min(t.courts, Math.floor(stillIn.length / 4)))
    })
    const kept = gap(gamesCounted(t.players, t.rounds.slice(0, from)))
    expect(gap(gamesCounted(t.players, t.rounds)), `${label}: never further apart than the kept rounds left them`).toBeLessThanOrEqual(Math.max(1, kept))
    expect(t.rounds.length - from, `${label}: rounds left`).toBeLessThanOrEqual(30)
    expect(shownStandings(t, { final: true }), `${label}: one row per team`).toHaveLength(new Set(t.players.map((p) => p.team)).size)
    expect(fromOnline(t.id, { game: toOnline(t) }), `${label}: the online copy comes back the same`).toEqual(t)
  }

  it("keeps every team rule after each change, in 40 games played at random", () => {
    for (let seed = 0; seed < 40; seed++) {
      const rng = seededRng(seed)
      const teams = 2 + Math.floor(rng() * 6)
      const names = LETTERS.slice(0, 2 * teams).map((l) => l + l.toLowerCase())
      const pairs = Array.from({ length: teams }, (_, i) => [names[2 * i], names[2 * i + 1]] as [string, string])
      let ids = 0
      const newId = () => `p${++ids}`
      const courts = Math.max(1, Math.min(1 + Math.floor(rng() * 3), Math.floor(teams / 2)))
      let t = createTeamTournament({ ...valid, playerNames: names, courts, roundCount: 2 + Math.floor(rng() * 6) }, pairs, { now: 0, newId, rng })
      for (let step = 0; step < 8; step++) {
        const roll = rng()
        const round = t.rounds[firstOpenRound(t)]
        if (roll < 0.4 && round) {
          t = setScore(t, firstOpenRound(t), round.matches[Math.floor(rng() * round.matches.length)].court, { a: 10, b: 6 })
        } else if (roll < 0.7) {
          const joining: [string, string] = [`New${seed}x${step}a`, `New${seed}x${step}b`]
          if (addTeamProblems(t, joining).length === 0) t = addTeam(t, joining, rng() < 0.5 ? "sameTime" : "sameMatches", { newId, rng })
        } else if (removeTeamProblems(t).length === 0) {
          const inTeams = [...new Set(t.players.filter((p) => !p.left).map((p) => p.team!))]
          t = removeTeam(t, inTeams[Math.floor(rng() * inTeams.length)], rng() < 0.5 ? "sameTime" : "sameMatches", rng() < 0.5, rng)
        }
        expectTeamRules(t, `seed ${seed}, step ${step}`)
      }
    }
  })
})

describe("team slots through any mix of edits", () => {
  it("never holds a name twice or a name no longer entered, with a card for every two players", () => {
    const pool = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((l) => l + l.toLowerCase())
    for (let seed = 0; seed < 200; seed++) {
      const rng = seededRng(seed)
      let names = pool.slice(0, 4 + Math.floor(rng() * 8))
      let slots = rng() < 0.5 ? randomTeams(names, rng) : fitTeams([], names)
      for (let step = 0; step < 20; step++) {
        const roll = rng()
        if (roll < 0.2) names = names.filter((_, i) => i !== Math.floor(rng() * names.length))
        else if (roll < 0.35) names = [...names, `New${step}`]
        slots = fitTeams(slots, names)
        if (roll >= 0.35 && roll < 0.65 && slots.length > 0) slots = clearSlot(slots, Math.floor(rng() * slots.length), rng() < 0.5 ? 0 : 1)
        const free = unteamed(slots, names)
        const empty = slots.flatMap((card, i) => card.flatMap((n, j) => (n === null ? [[i, j as 0 | 1] as const] : [])))
        if (roll >= 0.65 && free.length > 0 && empty.length > 0) slots = fillSlot(slots, empty[0][0], empty[0][1], free[0])

        const placed = slots.flat().filter((n) => n !== null)
        expect(new Set(placed).size).toBe(placed.length)
        expect(placed.every((n) => names.includes(n))).toBe(true)
        expect(slots).toHaveLength(Math.ceil(names.length / 2))
      }
    }
  })
})
