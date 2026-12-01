import { describe, expect, it } from "vitest"
import {
  computeStandings,
  finalStandings,
  formatDiff,
  formatPoints,
  joinNames,
  keptAsScored,
  placesMovedByScaling,
  playerNames,
  rowNames,
  shownPlacesMoved,
  shownStandings,
  teamStandings,
  winners,
} from "./standings"
import type { Match, PlayerId, Round } from "./types"

const ids = (n: number): PlayerId[] => Array.from({ length: n }, (_, i) => `p${i + 1}`)

// match("p1 p2", 6, 2, "p3 p4") — teamA scored 6, teamB scored 2.
function match(teamA: string, a: number | null, b: number | null, teamB: string, court = 1): Match {
  return {
    court,
    teamA: teamA.split(" ") as [PlayerId, PlayerId],
    teamB: teamB.split(" ") as [PlayerId, PlayerId],
    score: a === null || b === null ? null : { a, b },
  }
}
const round = (...matches: Match[]): Round => ({ matches, benched: [] })
const order = (rows: { playerId: PlayerId }[]) => rows.map((r) => r.playerId)

describe("computeStandings", () => {
  it("gives every player a team's points, so both partners score the same", () => {
    const rows = computeStandings(ids(4), [round(match("p1 p2", 6, 2, "p3 p4"))])
    const byId = Object.fromEntries(rows.map((r) => [r.playerId, r]))
    expect(byId.p1.points).toBe(6)
    expect(byId.p2.points).toBe(6)
    expect(byId.p3.points).toBe(2)
    expect(byId.p3.conceded).toBe(6)
    expect(byId.p3.diff).toBe(-4)
  })

  it("ranks players by total points scored", () => {
    const rows = computeStandings(ids(4), [
      round(match("p1 p2", 5, 3, "p3 p4")),
      round(match("p1 p3", 6, 2, "p2 p4")),
    ])
    // p1 5+6=11, p3 3+6=9, p2 5+2=7, p4 3+2=5
    expect(order(rows)).toEqual(["p1", "p3", "p2", "p4"])
    expect(rows.map((r) => r.points)).toEqual([11, 9, 7, 5])
  })

  it("ignores matches that have no score yet", () => {
    const rows = computeStandings(ids(4), [round(match("p1 p2", null, null, "p3 p4"))])
    expect(rows.every((r) => r.played === 0 && r.points === 0)).toBe(true)
  })

  it("counts wins, draws and losses", () => {
    const rows = computeStandings(ids(4), [
      round(match("p1 p2", 6, 2, "p3 p4")),
      round(match("p1 p3", 4, 4, "p2 p4")),
    ])
    const p1 = rows.find((r) => r.playerId === "p1")!
    expect([p1.played, p1.wins, p1.draws, p1.losses]).toEqual([2, 1, 1, 0])
  })

  it("lists a player who sat out every round with zero games", () => {
    const rows = computeStandings(ids(5), [{ matches: [match("p1 p2", 6, 2, "p3 p4")], benched: ["p5"] }])
    const p5 = rows.find((r) => r.playerId === "p5")!
    expect(p5.played).toBe(0)
    expect(p5.points).toBe(0)
  })

  it("breaks a points tie by point difference, in first-to mode", () => {
    // Both p1 and p5 score 8, but p5 conceded 2 and p1 conceded 6.
    const rows = computeStandings(ids(8), [
      round(match("p1 p2", 8, 6, "p3 p4", 1), match("p5 p6", 8, 2, "p7 p8", 2)),
    ])
    expect(order(rows).indexOf("p5")).toBeLessThan(order(rows).indexOf("p1"))
  })

  it("breaks a points and difference tie by head-to-head", () => {
    // p1 and p3 both finish on 8 points, diff 0, one win each. They met once
    // on opposite sides and p1 won, so p1 is above p3.
    const players = ["p3", "p1", "p2", "p4", "p5", "p6", "p7", "p8"]
    const rows = computeStandings(players, [
      round(match("p1 p2", 5, 3, "p3 p4", 1), match("p5 p6", 4, 4, "p7 p8", 2)),
      round(match("p1 p5", 3, 5, "p6 p7", 1), match("p3 p8", 5, 3, "p2 p4", 2)),
    ])
    const ranked = order(rows)
    expect(ranked.indexOf("p1")).toBeLessThan(ranked.indexOf("p3"))
  })

  it("breaks a tie by wins when head-to-head can't separate the players", () => {
    // p1 and p3 both finish on 8 points, diff 0, and never faced each other.
    // p1 drew twice; p3 won once and lost once, so p3 is above p1.
    const rows = computeStandings(ids(8), [
      round(match("p1 p2", 4, 4, "p5 p6", 1), match("p3 p4", 6, 2, "p7 p8", 2)),
      round(match("p1 p7", 4, 4, "p8 p4", 1), match("p3 p5", 2, 6, "p2 p6", 2)),
    ])
    const ranked = order(rows)
    expect(ranked.indexOf("p3")).toBeLessThan(ranked.indexOf("p1"))
  })

  it("gives players who are tied on everything the same rank", () => {
    const rows = computeStandings(ids(4), [round(match("p1 p2", 6, 2, "p3 p4"))])
    expect(rows.map((r) => r.rank)).toEqual([1, 1, 3, 3])
  })

  it("puts everyone level at rank 1 before any score is entered", () => {
    const rows = computeStandings(ids(5), [])
    expect(rows.map((r) => r.rank)).toEqual([1, 1, 1, 1, 1])
  })

  describe("final standings when some players played fewer games", () => {
    // 5 players, 2 rounds: p4 and p5 each sit out once, everyone else plays twice.
    const rounds: Round[] = [
      { matches: [match("p1 p2", 10, 6, "p3 p4")], benched: ["p5"] },
      { matches: [match("p5 p1", 8, 8, "p2 p3")], benched: ["p4"] },
    ]
    const byId = (rows: ReturnType<typeof computeStandings>) => Object.fromEntries(rows.map((r) => [r.playerId, r]))

    it("scales up their points in proportion to the points they did score", () => {
      const rows = byId(computeStandings(ids(5), rounds, { final: true }))
      expect(rows.p4.points).toBe(12) // 6 from 1 game, others played 2
      expect(rows.p4.bonus).toBe(6)
      expect(rows.p5.points).toBe(16) // 8 from 1 game
    })

    it("gives a player with no games 0 points, not a division by zero", () => {
      const rows = byId(computeStandings(ids(6), rounds, { final: true }))
      expect(rows.p6).toMatchObject({ points: 0, bonus: 0, diff: 0, played: 0 })
    })

    it("scales their point difference the same way", () => {
      const rows = byId(computeStandings(ids(5), rounds, { final: true }))
      expect(rows.p4.diff).toBe(-8) // -4 from 1 game, doubled
    })

    it("leaves players who played the most games alone", () => {
      const rows = byId(computeStandings(ids(5), rounds, { final: true }))
      expect(rows.p1.points).toBe(18)
      expect(rows.p1.bonus).toBe(0)
    })

    it("uses the scaled points for ranking", () => {
      const ranked = order(computeStandings(ids(5), rounds, { final: true }))
      expect(ranked.indexOf("p5")).toBeLessThan(ranked.indexOf("p3")) // 16 vs 14
    })

    it("says who moved up and who moved down because of the scaling", () => {
      // Unscaled p3 (14) is ahead of p5 (8); scaled, p5 (16) passes p3.
      const moved = placesMovedByScaling(ids(5), rounds)
      expect(moved.get("p5")).toBe(1)
      expect(moved.get("p3")).toBe(-1)
    })

    it("leaves out players whose place the scaling did not change", () => {
      const moved = placesMovedByScaling(ids(5), rounds)
      expect([...moved.keys()].sort()).toEqual(["p3", "p5"]) // p4 was scaled too, but stayed last
    })

    it("moves nobody when everyone played the same number of games", () => {
      expect(placesMovedByScaling(ids(4), [round(match("p1 p2", 10, 6, "p3 p4"))]).size).toBe(0)
    })

    it("does not scale anyone in live standings during the tournament", () => {
      const rows = byId(computeStandings(ids(5), rounds))
      expect(rows.p4.points).toBe(6)
      expect(rows.p4.bonus).toBe(0)
    })

    it("leaves a leaver set to Keep as scored out of the final scaling", () => {
      const rows = byId(computeStandings(ids(5), rounds, { final: true, notScaled: ["p5"] }))
      expect(rows.p5.points).toBe(8)
      expect(rows.p5.bonus).toBe(0)
      expect(rows.p5.diff).toBe(0)
      expect(rows.p4.points).toBe(12) // others still scaled
    })

    it("ranks a Keep as scored leaver on the points they scored", () => {
      const ranked = order(computeStandings(ids(5), rounds, { final: true, notScaled: ["p5"] }))
      expect(ranked.indexOf("p5")).toBeGreaterThan(ranked.indexOf("p3")) // 8 vs 14
    })

    it("moves a Keep as scored leaver down when someone is scaled past them", () => {
      // p5 stays on 8; p4 goes from 6 to 12 and passes them.
      const moved = placesMovedByScaling(ids(5), rounds, ["p5"])
      expect(moved.get("p5")).toBe(-1)
      expect(moved.get("p4")).toBe(1)
    })

    it("keeps a fractional result to two decimals", () => {
      // p4: 7 points from 2 games when others played 3 → 10.5
      const r: Round[] = [
        { matches: [match("p1 p2", 9, 7, "p3 p4")], benched: ["p5"] },
        { matches: [match("p1 p5", 16, 0, "p2 p4")], benched: ["p3"] },
        { matches: [match("p1 p2", 8, 8, "p3 p5")], benched: ["p4"] },
      ]
      expect(byId(computeStandings(ids(5), r, { final: true })).p4.points).toBe(10.5)
    })

    it("counts 27 points from 3 games as exactly 63 when others played 7", () => {
      // 27 × 7 ÷ 3 comes out as 63.00000000000001 in floating point, which
      // would rank above a player with a plain 63 instead of tying.
      const r: Round[] = [
        ...Array.from({ length: 3 }, () => round(match("p2 p5", 9, 7, "p3 p4"))),
        ...Array.from({ length: 4 }, () => round(match("p2 p1", 8, 8, "p3 p4"))),
      ]
      expect(byId(computeStandings(ids(5), r, { final: true })).p5.points).toBe(63)
    })
  })
})

describe("formatPoints", () => {
  it("shows whole points without decimals and scaled points to one decimal", () => {
    expect(formatPoints(16)).toBe("16")
    expect(formatPoints(10.5)).toBe("10.5")
    expect(formatPoints(13.33)).toBe("13.3")
  })
})

describe("formatDiff", () => {
  it("puts a plus in front of a difference above zero", () => {
    expect(formatDiff(12)).toBe("+12")
    expect(formatDiff(2.5)).toBe("+2.5")
  })

  it("leaves zero and a difference below zero as they are", () => {
    expect(formatDiff(0)).toBe("0")
    expect(formatDiff(-3)).toBe("-3")
  })
})

describe("winners", () => {
  it("is the player in first place", () => {
    const rows = computeStandings(ids(4), [round(match("p1 p2", 6, 2, "p3 p4")), round(match("p1 p3", 5, 3, "p2 p4"))])
    expect(winners(rows)).toEqual(["p1"])
  })

  it("is everyone sharing first place on a tie", () => {
    const rows = computeStandings(ids(4), [round(match("p1 p2", 6, 2, "p3 p4"))])
    expect(winners(rows).sort()).toEqual(["p1", "p2"])
  })

  it("is nobody when no game was scored", () => {
    expect(winners(computeStandings(ids(4), []))).toEqual([])
  })
})

describe("joinNames", () => {
  it("joins names the way you'd say them", () => {
    expect(joinNames(["Ana"])).toBe("Ana")
    expect(joinNames(["Ana", "Ben"])).toBe("Ana and Ben")
    expect(joinNames(["Ana", "Ben", "Cai"])).toBe("Ana, Ben and Cai")
  })
})

describe("keptAsScored", () => {
  it("lists only the leavers set to keep their points as scored", () => {
    const players = [
      { id: "p1", name: "Ana" },
      { id: "p2", name: "Ben", left: { scaleUp: true } },
      { id: "p3", name: "Cai", left: { scaleUp: false } },
      { id: "p4", name: "Dee", joinedAt: 2 },
    ]
    expect(keptAsScored(players)).toEqual(["p3"])
  })
})

describe("finalStandings", () => {
  it("scales up a player with fewer games but not a leaver who keeps their points as scored", () => {
    const players = [
      { id: "p1", name: "Ana" },
      { id: "p2", name: "Ben" },
      { id: "p3", name: "Cai" },
      { id: "p4", name: "Dee" },
      { id: "p5", name: "Eve", left: { scaleUp: false } },
    ]
    const rounds = [round(match("p1 p2", 6, 2, "p3 p4")), round(match("p1 p3", 5, 3, "p2 p5"))]
    const points = new Map(finalStandings({ players, rounds }).map((r) => [r.playerId, r.points]))
    expect(points.get("p4")).toBe(4) // 2 points from 1 game, when others played 2
    expect(points.get("p5")).toBe(3) // 3 points from 1 game, kept as scored
  })
})

describe("playerNames", () => {
  it("looks up each player's name by id", () => {
    const names = playerNames([
      { id: "p1", name: "Ana" },
      { id: "p2", name: "Ben" },
    ])
    expect(names.get("p2")).toBe("Ben")
  })
})

describe("teamStandings", () => {
  // Three teams: Ana & Ben (1), Cai & Dee (2), Eve & Fin (3).
  const players = [
    { id: "p1", name: "Ana", team: 1 },
    { id: "p2", name: "Ben", team: 1 },
    { id: "p3", name: "Cai", team: 2 },
    { id: "p4", name: "Dee", team: 2 },
    { id: "p5", name: "Eve", team: 3 },
    { id: "p6", name: "Fin", team: 3 },
  ]
  const ids6 = players.map((p) => p.id)
  const rounds = [
    { matches: [match("p1 p2", 10, 6, "p3 p4")], benched: ["p5", "p6"] },
    { matches: [match("p3 p4", 12, 4, "p5 p6")], benched: ["p1", "p2"] },
  ]

  it("shows one row per team, named after both partners", () => {
    const rows = teamStandings(computeStandings(ids6, rounds), players)
    expect(rows.map((r) => r.partners)).toEqual([
      ["p3", "p4"],
      ["p1", "p2"],
      ["p5", "p6"],
    ])
    expect(rows.map((r) => r.team)).toEqual([2, 1, 3])
  })

  it("gives a team the points each partner scored, not both added up", () => {
    const rows = teamStandings(computeStandings(ids6, rounds), players)
    expect(rows.map((r) => r.points)).toEqual([18, 10, 4])
    expect(rows.map((r) => r.played)).toEqual([2, 1, 1])
  })

  it("ranks teams 1, 2, 3, not by player places", () => {
    const rows = teamStandings(computeStandings(ids6, rounds), players)
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3])
  })

  it("gives teams tied on everything the same rank, and the next team the place after them", () => {
    const tied = [{ matches: [match("p1 p2", 8, 8, "p3 p4")], benched: ["p5", "p6"] }]
    const rows = teamStandings(computeStandings(ids6, tied), players)
    expect(rows.map((r) => r.rank)).toEqual([1, 1, 3])
  })

  it("orders teams by head-to-head when points and difference are tied", () => {
    // Ana & Ben and Cai & Dee both end on 12 points and +0; Cai & Dee beat them.
    const h2h = [
      { matches: [match("p3 p4", 5, 3, "p1 p2")], benched: ["p5", "p6"] },
      { matches: [match("p1 p2", 9, 7, "p5 p6")], benched: ["p3", "p4"] },
      { matches: [match("p3 p4", 7, 9, "p5 p6")], benched: ["p1", "p2"] },
    ]
    const rows = teamStandings(computeStandings(ids6, h2h), players)
    expect(rows.map((r) => r.team)).toEqual([3, 2, 1])
    expect(rows[1].points).toBe(rows[2].points)
  })

  it("scales up a team that played fewer games in the final standings", () => {
    const rows = teamStandings(finalStandings({ players, rounds }), players)
    const byTeam = new Map(rows.map((r) => [r.team, r]))
    expect(byTeam.get(1)!.points).toBe(20) // 10 from 1 game, when Cai & Dee played 2
    expect(byTeam.get(3)!.points).toBe(8)
    expect(byTeam.get(2)!.points).toBe(18)
  })

  it("a renamed player's team keeps its row and points", () => {
    const renamed = players.map((p) => (p.id === "p2" ? { ...p, name: "Bea" } : p))
    const before = teamStandings(computeStandings(ids6, rounds), players)
    const after = teamStandings(computeStandings(ids6, rounds), renamed)
    expect(after).toEqual(before)
  })
})

describe("the standings shown for a game", () => {
  const teams = [
    { id: "p1", name: "Ana", team: 1 },
    { id: "p2", name: "Ben", team: 1 },
    { id: "p3", name: "Cai", team: 2 },
    { id: "p4", name: "Dee", team: 2 },
    { id: "p5", name: "Eve", team: 3 },
    { id: "p6", name: "Fin", team: 3 },
  ]
  // Cai & Dee play twice; the others once each.
  const rounds = [
    { matches: [match("p1 p2", 10, 6, "p3 p4")], benched: ["p5", "p6"] },
    { matches: [match("p3 p4", 12, 4, "p5 p6")], benched: ["p1", "p2"] },
  ]

  it("has one row per team in a Team Americano", () => {
    expect(shownStandings({ players: teams, rounds }).map((r) => r.playerId)).toEqual(["p3", "p1", "p5"])
  })

  it("has one row per player in an Americano", () => {
    const players = teams.map(({ id, name }) => ({ id, name }))
    expect(shownStandings({ players, rounds })).toHaveLength(6)
  })

  it("scales teams with fewer games up only in the final standings", () => {
    expect(shownStandings({ players: teams, rounds }).map((r) => r.points)).toEqual([18, 10, 4])
    expect(shownStandings({ players: teams, rounds }, { final: true }).map((r) => r.points)).toEqual([20, 18, 8])
  })

  it("leaves a removed team set to Keep as scored out of the final scaling", () => {
    const left = teams.map((p) => (p.team === 1 ? { ...p, left: { scaleUp: false } } : p))
    const points = new Map(shownStandings({ players: left, rounds }, { final: true }).map((r) => [r.playerId, r.points]))
    expect(points.get("p1")).toBe(10) // Ana & Ben: 10 from 1 game, kept as scored
    expect(points.get("p5")).toBe(8) // Eve & Fin: 4 from 1 game, scaled to 2
  })

  it("names every player of a team after both partners", () => {
    const names = rowNames(teams)
    expect(names.get("p1")).toBe("Ana & Ben")
    expect(names.get("p2")).toBe("Ana & Ben")
    expect(names.get("p6")).toBe("Eve & Fin")
  })

  it("names players by their own name in an Americano", () => {
    expect(rowNames([{ id: "p1", name: "Ana" }]).get("p1")).toBe("Ana")
  })

  it("counts the places a team moved through the scaling in teams, not players", () => {
    // Unscaled: Cai & Dee 18, Ana & Ben 10. Scaled: Ana & Ben 20, one place up.
    expect(shownPlacesMoved({ players: teams, rounds })).toEqual(
      new Map([
        ["p1", 1],
        ["p2", 1],
        ["p3", -1],
        ["p4", -1],
      ]),
    )
  })
})
