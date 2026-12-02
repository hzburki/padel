// Team Americano played by tapping: both ways of making teams, a whole game,
// teams coming and going, and a broadcast with a second organiser. No stored
// images. Broadcasts go to the local emulators. See taps.ts for the steps.
import { expect, test, type Page } from "@playwright/test"
import {
  addScorer,
  addTeam,
  catchShare,
  closeOtherPhones,
  courts,
  emulatorsReady,
  fillAmericano,
  fillTeamAmericano,
  finishTournament,
  home,
  newPhone,
  newTeamAmericano,
  PNG_START,
  removeTeam,
  score,
  sharedFile,
  sheet,
  startTournament,
  tap,
  unscored,
  watchLink,
} from "./taps"

const SIX = ["Ann", "Ben", "Cal", "Dee", "Eve", "Fay"]
const EIGHT = [...SIX, "Gus", "Hal"]

const start = (page: Page) => page.getByRole("button", { name: "Start tournament" })
const slots = (page: Page) => page.locator('button[aria-label^="Pick a player for team"]').filter({ visible: true })
const standings = (page: Page) => page.locator("ol").filter({ visible: true }).last()
// The rounds list on screen: every match and who sits out.
const rounds = (page: Page) => page.locator("main").filter({ visible: true })

test.beforeAll(({ playwright }) => emulatorsReady(playwright))
test.afterEach(closeOtherPhones)

test("random teams: shuffled, changed by hand, played to the share image", async ({ page }) => {
  await catchShare(page)
  await fillTeamAmericano(page, { name: "Random six", players: SIX })
  await expect(page.locator("main").filter({ visible: true }).getByText("Team 3")).toBeVisible()
  await expect(slots(page)).toHaveCount(0)
  await expect(start(page)).toBeEnabled()

  // × takes a player out: Start waits until the slot is filled again.
  const first = page.locator('button[aria-label^="Take "]').filter({ visible: true }).first()
  const name = /Take (\w+) out/.exec((await first.getAttribute("aria-label"))!)![1]
  await first.click()
  await expect(start(page)).toBeDisabled()
  await expect(page.getByText("Put every player in a team.")).toBeVisible()
  await slots(page).first().click()
  // Only the player in no team is offered, and the search narrows it.
  await expect(sheet(page).getByRole("button")).toHaveCount(1)
  await sheet(page).getByLabel("Search").fill("zz")
  await expect(sheet(page).getByText("No match")).toBeVisible()
  await sheet(page).getByLabel("Search").fill(name.slice(0, 2))
  await sheet(page).getByRole("button", { name }).click()
  await expect(start(page)).toBeEnabled()

  // Shuffle pairs everyone again: every slot is still filled.
  await tap(page, 'button:has-text("Shuffle")')
  await expect(slots(page)).toHaveCount(0)

  // A seventh name: no error yet, Start waits. Shuffle with 7 says why and
  // changes no team; the error stays until the count is even again.
  const teamsBefore = await page.locator("ol").filter({ visible: true }).first().innerText()
  await page.getByPlaceholder("Next player").fill("Gus")
  await tap(page, 'button[aria-label="Add player"]')
  await expect(start(page)).toBeDisabled()
  await expect(page.getByText("Add or remove a player. Teams are 2 each.")).toHaveCount(0)
  await tap(page, 'button:has-text("Shuffle")')
  await expect(page.getByText("Add or remove a player. Teams are 2 each.")).toHaveCount(1)
  await expect(page.locator("ol").filter({ visible: true }).first()).toContainText(teamsBefore.split("\n")[1])
  await page.getByPlaceholder("Next player").fill("Hal")
  await tap(page, 'button[aria-label="Add player"]')
  await expect(page.getByText("Add or remove a player. Teams are 2 each.")).toHaveCount(0)
  await tap(page, 'button[aria-label="Remove Hal"]')
  await expect(page.getByText("Add or remove a player. Teams are 2 each.")).toHaveCount(0)
  await tap(page, 'button[aria-label="Remove Gus"]')
  await expect(slots(page)).toHaveCount(0)
  await expect(start(page)).toBeEnabled()

  // The setup speaks of teams: who sits out, and what fewer rounds mean.
  await expect(page.getByText("1 match at a time, 1 team sitting out each round.")).toBeVisible()
  await tap(page, 'button[aria-label="Fewer"]', 2)
  await expect(sheet(page).getByText("2 teams will play one match fewer")).toBeVisible()
  await sheet(page).getByRole("button", { name: /Use 3 rounds/ }).click()

  await startTournament(page)
  // 3 teams on 1 court: one team sits out each round, named as a team.
  await expect(page.getByText(/Sitting out: \w+ & \w+$/).first()).toBeVisible()
  while ((await unscored(page).count()) > 0) await score(page, unscored(page).first(), 9)
  await tap(page, 'button:has-text("Standings")')
  await expect(standings(page).locator("li")).toHaveCount(3)
  await expect(standings(page)).toContainText(" & ")

  await finishTournament(page)
  await expect(sheet(page).getByText(/owe everyone a treat/)).toBeVisible()
  await sheet(page).getByRole("button", { name: "Share" }).click()
  await expect.poll(() => sharedFile(page)).toMatchObject({ type: "image/png", start: PNG_START })
  await sheet(page).getByRole("button", { name: "Close" }).click()
  await home(page)
  await expect(page.locator("button", { hasText: "Random six" })).toContainText("🏆")
  await expect(page.locator("button", { hasText: "Random six" })).toContainText(" & ")
})

test("picked teams: every slot by hand, and no start with an odd number of players", async ({ page }) => {
  await fillAmericano(page, { name: "Picked", players: [...SIX.slice(0, 4), "Eve"] })
  await tap(page, 'button:has-text("Team Americano")')
  // An odd count: no error while names go in. Pick teams or Random teams
  // says why they can't be made yet, and makes none.
  await expect(page.getByText("Add or remove a player. Teams are 2 each.")).toHaveCount(0)
  await tap(page, 'button:has-text("Pick teams")')
  await expect(page.getByText("Add or remove a player. Teams are 2 each.")).toHaveCount(1)
  await expect(slots(page)).toHaveCount(0)
  await tap(page, 'button:has-text("Random teams")')
  await expect(page.getByText("Add or remove a player. Teams are 2 each.")).toHaveCount(1)
  await expect(page.locator("main").filter({ visible: true }).getByText("Team 1")).toHaveCount(0)
  // No half teams: with an odd count, nothing about who sits out or rounds.
  await expect(page.getByText("sitting out")).toHaveCount(0)
  await page.locator('button[aria-label="More"]').filter({ visible: true }).last().click()
  await expect(page.getByText("one match fewer")).toHaveCount(0)
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await page.locator('button[aria-label="Fewer"]').filter({ visible: true }).last().click()

  // A fifth name goes, the error with it, and the teams are picked one slot at a time.
  await tap(page, 'button[aria-label="Remove Eve"]')
  await expect(page.getByText("Add or remove a player. Teams are 2 each.")).toHaveCount(0)
  await tap(page, 'button:has-text("Pick teams")')
  await expect(slots(page)).toHaveCount(4)
  for (const name of ["Ann", "Dee", "Ben", "Cal"]) {
    await slots(page).first().click()
    await sheet(page).getByRole("button", { name }).click()
  }
  await expect(slots(page)).toHaveCount(0)
  await startTournament(page)
  await expect(courts(page).first()).toContainText("Ann & Dee")
  await expect(courts(page).first()).toContainText("Ben & Cal")

  // With only 2 teams in, a team can be added but none removed.
  await tap(page, 'button[aria-label="More"]')
  await tap(page, 'button:has-text("Add or remove teams")')
  await expect(sheet(page).getByText("Add a team below.")).toBeVisible()
  await expect(sheet(page).getByRole("button", { name: /^Remove / })).toHaveCount(0)
})

test("a team joins and one leaves mid game; a rename keeps the team's points; play again keeps the teams", async ({ page }) => {
  await newTeamAmericano(page, { name: "Comings", players: EIGHT, courts: 2 })
  await score(page, unscored(page).first(), 10)
  await score(page, unscored(page).first(), 10)

  // No single player can be removed: the sheet is about teams.
  await tap(page, 'button[aria-label="More"]')
  await expect(sheet(page).getByRole("button", { name: "Add or remove players" })).toHaveCount(0)
  await page.keyboard.press("Escape")

  // Adding a team asks how long to play, and says what each choice costs.
  await tap(page, 'button[aria-label="More"]')
  await tap(page, 'button:has-text("Add or remove teams")')
  await sheet(page).getByLabel("New team, first player").fill("Ivy")
  await sheet(page).getByLabel("New team, partner").fill("Jo")
  await expect(sheet(page).getByRole("button", { name: /Same time/ })).toContainText("Ends on time")
  // 5 teams on 2 courts can't all come out level within reach: it says so.
  await expect(sheet(page).getByRole("button", { name: /Same matches/ })).toContainText("+1 round · takes longer")
  await expect(sheet(page).getByRole("button", { name: /Same matches/ })).toContainText("Some play fewer matches")
  await sheet(page).getByRole("button", { name: "Add Ivy & Jo" }).click()
  await expect(sheet(page)).toHaveCount(0)
  await expect(page.getByText("Ivy & Jo are in")).toBeVisible()
  await expect(rounds(page)).toContainText("Ivy & Jo")
  // The scored round is kept as it was.
  await expect(courts(page).nth(0)).toContainText("10")
  await expect(courts(page).nth(1)).toContainText("10")

  // A team leaves: 4 teams fill 2 courts, so both choices end level and
  // each card says so in short.
  const leaving = (await courts(page).nth(0).innerText()).split("\n").find((line) => line.includes(" & "))!
  await tap(page, 'button[aria-label="More"]')
  await tap(page, 'button:has-text("Add or remove teams")')
  await sheet(page).getByRole("button", { name: `Remove ${leaving}` }).click()
  for (const name of [/Same time/, /Same matches/]) {
    await expect(sheet(page).getByRole("button", { name })).toContainText("Matches stay equal")
    await expect(sheet(page).getByRole("button", { name })).not.toContainText("Everyone plays")
  }
  await expect(sheet(page).getByRole("button", { name: /Same matches/ })).toContainText("−1 round · ends sooner")
  await sheet(page).getByRole("button", { name: "Remove", exact: true }).click()
  await expect(sheet(page)).toHaveCount(0)
  await expect(unscored(page).filter({ hasText: leaving })).toHaveCount(0)
  await tap(page, 'button:has-text("Standings")')
  await expect(standings(page).locator("li", { hasText: leaving })).toContainText("left")

  // Rename a player: the row keeps its points.
  const row = standings(page).locator("li").first()
  const points = (await row.innerText()).split("\n").at(-1)!
  const [old] = (await row.innerText()).split("\n")[1].split(" & ")
  await tap(page, 'button[aria-label="More"]')
  await tap(page, 'button:has-text("Edit names")')
  await sheet(page).locator(`input[value="${old}"]`).fill("Zed")
  await sheet(page).getByRole("button", { name: "Save names" }).click()
  await expect(standings(page).locator("li").first()).toContainText("Zed")
  await expect(standings(page).locator("li").first()).toContainText(points)

  await tap(page, 'button[aria-label="More"]')
  await tap(page, 'button:has-text("Play again")')
  await expect(page.getByRole("button", { name: "Team Americano" })).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByText("Team 4")).toBeVisible()
  await expect(slots(page)).toHaveCount(0)
  await expect(start(page)).toBeEnabled()
})

// Only the stream that brings the online copy is stopped: writes still go out.
const deaf = (page: Page) =>
  page.route(/\/Listen\/channel/, (route) => (route.request().method() === "GET" ? new Promise(() => {}) : route.continue()))

test("a broadcast team game: a friend sees teams, an added organiser adds and removes a team", async ({ page, browser }) => {
  await newTeamAmericano(page, { name: "Teams live", players: EIGHT, courts: 2 })
  const link = await addScorer(page)
  const scorer = await newPhone(browser)
  await scorer.goto(link)
  await expect(scorer.getByText("You're an organiser.")).toBeVisible()
  const watcher = await newPhone(browser)
  await watcher.goto(watchLink(link))
  await expect(watcher.getByText("Watch only.")).toBeVisible()

  // The whole first round is scored, so a team can join.
  await score(scorer, unscored(scorer).first(), 10)
  await score(scorer, unscored(scorer).first(), 10)
  await expect(courts(page).nth(1)).toContainText("10")
  await tap(watcher, 'button:has-text("Standings")')
  await expect(standings(watcher).locator("li")).toHaveCount(4)
  await expect(standings(watcher)).toContainText(" & ")

  await addTeam(scorer, ["Ivy", "Jo"])
  for (const phone of [page, scorer]) await expect(rounds(phone)).toContainText("Ivy & Jo")
  await expect(standings(watcher)).toContainText("Ivy & Jo")
  await removeTeam(scorer, "Ivy & Jo")
  for (const phone of [page, scorer]) await expect(unscored(phone).filter({ hasText: "Ivy & Jo" })).toHaveCount(0)
})

test("two organisers adding a team at once: the one who missed the other's is told to try again", async ({ page, browser }) => {
  await deaf(page)
  await newTeamAmericano(page, { name: "Both add teams", players: SIX })
  const link = await addScorer(page)
  const scorer = await newPhone(browser)
  await scorer.goto(link)
  await expect(scorer.getByText("You're an organiser.")).toBeVisible()

  await addTeam(scorer, ["Ivy", "Jo"])
  await expect(rounds(scorer)).toContainText("Ivy & Jo")
  // The organiser never heard of Ivy & Jo, so their rounds have no place for them.
  await addTeam(page, ["Kim", "Lu"])
  await expect(page.getByText("Not saved. Try again")).toBeVisible()

  await page.unrouteAll({ behavior: "ignoreErrors" })
  for (const phone of [page, scorer]) {
    await phone.reload()
    await expect(rounds(phone)).toContainText("Ivy & Jo")
    await expect(rounds(phone)).not.toContainText("Kim & Lu")
  }
})
