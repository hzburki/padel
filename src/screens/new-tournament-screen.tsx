import { Plus, TriangleAlert, X } from "lucide-react"
import { useRef, useState, type ReactNode } from "react"
import type { Route } from "@/App"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { gamesSplit, suggestedRoundCount, type GamesSplit } from "@/lib/americano"
import { courtsInPlay } from "@/lib/bench"
import { suggestedTeamRounds } from "@/lib/team-schedule"
import { MAX_TARGET, MIN_TARGET } from "@/lib/scoring"
import { randomId } from "@/lib/ids"
import { requestPersistentStorage, saveTournament } from "@/lib/storage"
import {
  cleanPlayerName,
  cleanPlayerNames,
  createTeamTournament,
  createTournament,
  defaultGameName,
  fitTeams,
  MAX_ROUNDS,
  maxCourts,
  MIN_PLAYERS,
  type PreviousSetup,
  repeatedNames,
  setupProblems,
  teamSetupProblems,
  TEAMS_OF_TWO,
  type TeamSlots,
} from "@/lib/tournament"
import type { ScoringMode } from "@/lib/types"
import { Hint, Section } from "@/components/ui/section"
import { NameTaken } from "@/components/name-taken"
import { TeamPicker } from "@/components/team-picker"
import { ConfirmSheet } from "@/components/ui/confirm-sheet"
import { Screen } from "@/components/screen"
import { Stepper } from "@/components/ui/stepper"
import { Segmented } from "@/components/ui/segmented"
import { Sheet } from "@/components/ui/sheet"
import { useBackHandler, useNav } from "@/components/nav"


export function NewTournamentScreen({
  from,
  top,
  active = true,
  teamGame = false,
}: {
  from?: PreviousSetup
  top?: ReactNode // shown above the first field
  active?: boolean // false while the match form is showing instead
  teamGame?: boolean // a Team Americano: fixed pairs
}) {
  const nav = useNav<Route>()
  // Follows the kind of game until the organiser types a name of their own.
  const [typedName, setName] = useState<string | null>(null)
  const [today] = useState(() => new Date())
  const name = typedName ?? defaultGameName(teamGame ? "teams" : "americano", today)
  const [players, setPlayers] = useState<string[]>(from?.playerNames ?? [])
  const [draft, setDraft] = useState("")
  const [draftTaken, setDraftTaken] = useState(false) // the name just tried is already in the list
  const [courts, setCourts] = useState(from?.courts ?? 1)
  const [target, setTarget] = useState(from?.target ?? 16)
  const [scoringMode, setScoringMode] = useState<ScoringMode>(from?.scoringMode ?? "total")
  const [roundsChosen, setRoundsChosen] = useState<number | null>(null) // null: follow the suggestion
  const [starting, setStarting] = useState(false)
  // The off-suggestion rounds warning: where it was opened from, and whether
  // it has been shown yet. It shows once per setup — as soon as the rounds
  // move off the suggestion, or on Start if they got there another way.
  const [warnRounds, setWarnRounds] = useState<"rounds" | "start" | null>(null)
  const [roundsWarned, setRoundsWarned] = useState(false)
  const [startFailed, setStartFailed] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [pickTarget, setPickTarget] = useState(false)
  // The team cards, null until Random teams or Pick teams is tapped. Play
  // again starts with the same teams.
  const [slots, setSlots] = useState<TeamSlots | null>(from?.teams ?? null)
  const draftRef = useRef<HTMLInputElement>(null)

  // The typed-but-not-added name still counts, so nobody gets lost. One
  // turned away for being taken does not.
  const names = cleanPlayerNames(draftTaken ? players : [...players, draft])
  const courtLimit = maxCourts(names.length)
  const usedCourts = Math.min(courts, courtLimit)
  // In a team game the cards follow the name list: a removed name leaves its
  // slot empty, a new one is in no team.
  const teams = slots && fitTeams(slots, names)
  // Enough players to speak of who sits out and how many rounds. In a team
  // game an odd count would mean half a team, so it waits for an even one.
  const halfTeam = teamGame && names.length >= MIN_PLAYERS && names.length % 2 !== 0
  const enough = names.length >= MIN_PLAYERS && !halfTeam
  const suggested = !enough
    ? 1
    : teamGame
      ? suggestedTeamRounds(names.length / 2, usedCourts)
      : suggestedRoundCount(names.length, usedCourts)
  const roundCount = roundsChosen ?? suggested

  const input = { name, playerNames: names, courts: usedCourts, target, scoringMode, roundCount }
  const problems = teamGame ? teamSetupProblems(input, teams) : setupProblems(input)
  const split = gamesSplit(names.length, usedCourts, roundCount)
  // How the chosen round count differs from the suggested one, if it does.
  const roundsOff: RoundsOff | null =
    !enough || roundCount === suggested
      ? null
      : split.playersWithFewer > 0
        ? "uneven"
        : roundCount < suggested
          ? "fewer"
          : "more"

  // Leaving with players entered asks first, whichever way back is triggered.
  // Players carried over from the last tournament don't count until changed.
  const dirty = names.join("\n") !== (from?.playerNames ?? []).join("\n") && names.length > 0 && !starting
  useBackHandler(dirty && active, () => setConfirmDiscard(true))

  const addDraft = () => {
    const n = cleanPlayerName(draft)
    if (n === "") return
    if (repeatedNames([...players, n]).has(players.length)) {
      setDraftTaken(true)
      return
    }
    setPlayers((p) => [...p, n])
    setDraft("")
    draftRef.current?.focus()
  }

  const start = () => {
    if (problems.length > 0 || starting) return
    setWarnRounds(null)
    setStartFailed(false)
    setStarting(true)
    requestPersistentStorage()
    // Let the button repaint before the schedule search, which can take a
    // moment with many players.
    setTimeout(async () => {
      try {
        const deps = { now: Date.now(), newId: randomId }
        const tournament = teamGame
          ? createTeamTournament(input, teams as [string, string][], deps)
          : createTournament(input, deps)
        await saveTournament(tournament)
        nav.replace({ name: "tournament", id: tournament.id })
      } catch {
        // Never leave the button spinning: say so and let them try again.
        setStarting(false)
        setStartFailed(true)
      }
    }, 30)
  }

  const playing = courtsInPlay(names.length, usedCourts) * 4
  const sitting = names.length - playing

  return (
    <Screen
      title="New game"
      footer={
        <div className="space-y-2">
          {startFailed && (
            <p className="text-center text-sm text-destructive">
              The tournament couldn't be saved on this phone. Try again.
            </p>
          )}
          {/* Half a team is said in the Teams section. */}
          {problems.length > 0 && names.length > 0 && problems[0] !== TEAMS_OF_TWO && (
            <p className="text-center text-sm text-muted-foreground">{problems[0]}</p>
          )}
          <Button
            variant="ball"
            size="lg"
            disabled={problems.length > 0 || starting}
            onClick={() => {
              if (roundsOff && !roundsWarned) {
                setRoundsWarned(true)
                setWarnRounds("start")
              } else start()
            }}
          >
            {starting ? "Making the schedule…" : "Start tournament"}
          </Button>
        </div>
      }
    >
      {top}
      <Section title="Name">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Section>

      <Section title="Players" count={names.length > 0 ? names.length : undefined}>
        {players.length > 0 && (
          <ul className="mb-3 flex flex-wrap gap-2">
            {players.map((p, i) => (
              <li key={i} className="flex h-11 max-w-full items-center rounded-full bg-card pl-4 shadow-[inset_0_0_0_1.5px_var(--border)]">
                <span className="min-w-0 truncate font-semibold">{p}</span>
                <button
                  type="button"
                  aria-label={`Remove ${p}`}
                  onClick={() => {
                    setPlayers((all) => all.filter((_, j) => j !== i))
                    setDraftTaken(false) // the name it clashed with may be the one going
                  }}
                  className="flex h-11 w-10 shrink-0 items-center justify-center rounded-r-full text-muted-foreground active:text-destructive"
                >
                  <X className="size-4" strokeWidth={2.5} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="relative"
          onSubmit={(e) => {
            e.preventDefault()
            addDraft()
          }}
        >
          <Input
            ref={draftRef}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              setDraftTaken(false)
            }}
            placeholder={players.length === 0 ? "First player's name" : "Next player"}
            enterKeyHint="next"
            autoCapitalize="words"
            className="pr-16"
            aria-invalid={draftTaken}
          />
          <button
            type="submit"
            aria-label="Add player"
            disabled={draft.trim() === ""}
            className="absolute top-1.5 right-1.5 flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-colors active:scale-95 disabled:bg-secondary disabled:text-primary/40"
          >
            <Plus className="size-5" strokeWidth={2.75} />
          </button>
        </form>
        {draftTaken && <NameTaken name={draft} />}
      </Section>

      {teamGame && names.length >= MIN_PLAYERS && (
        <Section title="Teams" count={teams && !halfTeam ? teams.length : undefined}>
          {/* The team choice waits for an even count; the cards stay as they were. */}
          {halfTeam ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {TEAMS_OF_TWO}
            </p>
          ) : (
            <TeamPicker names={names} teams={teams} onChange={setSlots} />
          )}
        </Section>
      )}

      <Section title="Courts">
        <Stepper
          value={usedCourts}
          min={1}
          max={courtLimit}
          onChange={(n) => {
            setCourts(n)
            setRoundsChosen(null) // courts change the ideal round count, so follow it again
          }}
          unit={(n) => (n === 1 ? "court" : "courts")}
        />
        {enough && (
          <Hint>
            {courtsInPlay(names.length, usedCourts) === 1 ? "1 match" : `${playing / 4} matches`} at a time
            {sitting === 0
              ? ", nobody sits out."
              : teamGame
                ? `, ${sitting / 2} ${sitting === 2 ? "team" : "teams"} sitting out each round.`
                : `, ${sitting} sitting out each round.`}
          </Hint>
        )}
      </Section>

      <Section title="Scoring">
        <Segmented
          options={[
            ["total", "Total points"],
            ["firstTo", "First to"],
          ]}
          value={scoringMode}
          onChange={setScoringMode}
        />
        <div className="mt-2">
          <Stepper
            value={target}
            min={MIN_TARGET}
            max={MAX_TARGET}
            onChange={setTarget}
            unit={() => "points a game"}
            onValueTap={() => setPickTarget(true)}
          />
        </div>
        <Hint>
          {scoringMode === "total"
            ? `Every game is ${target} points in total, like ${Math.ceil(target / 2) + 2}–${Math.floor(target / 2) - 2}.`
            : `A game ends when one team reaches ${target}.`}
        </Hint>
      </Section>

      <Section title="Rounds">
        <Stepper
          value={roundCount}
          min={1}
          max={MAX_ROUNDS}
          onChange={(n) => {
            setRoundsChosen(n)
            if (!roundsWarned && enough && n !== suggested) {
              setRoundsWarned(true)
              setWarnRounds("rounds")
            }
          }}
          unit={(n) => (n === 1 ? "round" : "rounds")}
        />
        {/* Only speak up when the count isn't the suggested one. */}
        {roundsOff && (
          <Hint>
            {roundsOff === "uneven"
              ? teamGame
                ? `${split.playersWithFewer / 2} ${split.playersWithFewer === 2 ? "team plays" : "teams play"} one match fewer.`
                : `${split.playersWithFewer} ${split.playersWithFewer === 1 ? "player plays" : "players play"} one match fewer.`
              : roundsOff === "fewer"
                ? teamGame
                  ? "Some teams won't get to meet."
                  : "Some pairs won't get to partner up."
                : teamGame
                  ? "Some teams will meet twice."
                  : "Some pairs will partner up twice."}{" "}
            <button type="button" className="-my-3 inline-block py-3 font-medium text-primary" onClick={() => setRoundsChosen(null)}>
              Use {suggested} rounds
            </button>
          </Hint>
        )}
      </Section>

      <Sheet open={pickTarget} onClose={() => setPickTarget(false)}>
        <p className="px-1 text-2xl type-display">Points per game</p>
        <p className="mb-3 px-1 text-sm text-muted-foreground">
          {scoringMode === "total" ? "The two scores add up to this." : "The first team to reach this wins."}
        </p>
        <div className="grid grid-cols-5 gap-1.5">
          {Array.from({ length: MAX_TARGET - MIN_TARGET + 1 }, (_, i) => MIN_TARGET + i).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                setTarget(n)
                setPickTarget(false)
              }}
              className={`h-14 rounded-xl text-[1.75rem] type-display active:scale-95 ${
                n === target ? "bg-primary text-primary-foreground" : "bg-card shadow-[inset_0_0_0_1.5px_var(--border)]"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </Sheet>

      <ConfirmSheet
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title="Discard this tournament?"
        cancelLabel="Keep editing"
        confirmLabel="Discard"
        onConfirm={() => {
          setConfirmDiscard(false)
          nav.back({ force: true })
        }}
        destructive
      >
        The {names.length} {names.length === 1 ? "player" : "players"} you added won't be saved.
      </ConfirmSheet>

      <Sheet open={warnRounds !== null && roundsOff !== null} onClose={() => setWarnRounds(null)}>
        {roundsOff && (
          <RoundsWarning
            off={roundsOff}
            teamGame={teamGame}
            playerCount={names.length}
            pairsPerRound={playing / 2}
            roundCount={roundCount}
            split={split}
            suggested={suggested}
            suggestedGames={gamesSplit(names.length, usedCourts, suggested).fewer}
            onUseSuggested={() => {
              setRoundsChosen(null)
              setWarnRounds(null)
            }}
            onAccept={warnRounds === "start" ? start : () => setWarnRounds(null)}
            acceptLabel={`${warnRounds === "start" ? "Start with" : "Keep"} ${roundCount} rounds`}
          />
        )}
      </Sheet>
    </Screen>
  )
}

type RoundsOff = "uneven" | "fewer" | "more"

// Shown once when the round count leaves the suggested one: a short
// warning, with the numbers behind it one tap away.
function RoundsWarning({
  off,
  teamGame,
  playerCount,
  pairsPerRound,
  roundCount,
  split,
  suggested,
  suggestedGames,
  onUseSuggested,
  onAccept,
  acceptLabel,
}: {
  off: RoundsOff
  teamGame: boolean
  playerCount: number
  pairsPerRound: number
  roundCount: number
  split: GamesSplit
  suggested: number
  suggestedGames: number
  onUseSuggested: () => void
  onAccept: () => void
  acceptLabel: string
}) {
  const [details, setDetails] = useState(false)
  const { fewer, more: others } = split
  const matches = (k: number) => `${k} ${k === 1 ? "match" : "matches"}`
  // In a team game the sums are of teams and the matches between them, not
  // of players and partners.
  const n = teamGame ? split.playersWithFewer / 2 : split.playersWithFewer
  const unit = (k: number) => (teamGame ? (k === 1 ? "team" : "teams") : k === 1 ? "player" : "players")
  const count = teamGame ? playerCount / 2 : playerCount
  const perRound = teamGame ? pairsPerRound / 2 : pairsPerRound
  const pairs = (count * (count - 1)) / 2
  const onCourt = roundCount * perRound
  const examplePoints = fewer * 10
  const scaled = Math.round((examplePoints * others) / Math.max(fewer, 1))

  const title =
    off === "uneven"
      ? `${n} ${unit(n)} will play one match fewer`
      : off === "fewer"
        ? teamGame
          ? "Not every team gets to meet"
          : "Not everyone gets to partner up"
        : teamGame
          ? "Some teams will meet twice"
          : "Some pairs will partner up twice"
  const message =
    off === "uneven"
      ? "Their points get scaled up at the end to keep it fair."
      : off === "fewer"
        ? teamGame
          ? "There aren't enough rounds for every team to play every other once."
          : "There aren't enough rounds for everyone to play together once."
        : teamGame
          ? "There are more rounds than there are teams to meet."
          : "There are more rounds than there are partners to go round."

  return (
    <div className="text-center">
      <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <TriangleAlert className="size-8" strokeWidth={2.5} aria-hidden />
      </div>
      <p className="mt-3 text-2xl type-display">{title}</p>
      <p className="mt-1 text-muted-foreground">{message}</p>

      <Button size="lg" className="mt-5" onClick={onUseSuggested}>
        Use {suggested} rounds, everyone plays {suggestedGames}
      </Button>
      <Button variant="ghost" className="mt-1 h-12 w-full text-base font-medium text-muted-foreground" onClick={onAccept}>
        {acceptLabel}
      </Button>

      {details ? (
        <div className="mt-3 text-left">
          {off === "uneven" ? (
            <>
              <div className="overflow-hidden rounded-lg border bg-card">
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-muted-foreground">
                    {n} {unit(n)}
                  </span>
                  <span className="font-semibold">{matches(fewer)}</span>
                </div>
                <div className="flex items-center justify-between border-t px-4 py-3">
                  <span className="text-muted-foreground">Everyone else</span>
                  <span className="font-semibold">{matches(others)}</span>
                </div>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                With {roundCount} rounds the sit-outs don't come out even. At the end, {unit(2)} with fewer matches get
                their points scaled up as if they had played {others}: {examplePoints} points from {matches(fewer)}{" "}
                counts as {scaled}.
              </p>
            </>
          ) : teamGame ? (
            <p className="text-sm text-muted-foreground">
              {count} teams make {pairs} possible matches, and each round puts {perRound} of them on court.{" "}
              {off === "fewer"
                ? `${roundCount} rounds leave at least ${pairs - onCourt} matches unplayed.`
                : `${roundCount} rounds fit ${onCourt}, so at least ${onCourt - pairs} matches repeat.`}{" "}
              {suggested} rounds gives room for every team to play every other once.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {playerCount} players make {pairs} possible pairs, and each round puts {pairsPerRound} of them on court.{" "}
              {off === "fewer"
                ? `${roundCount} rounds leave at least ${pairs - onCourt} pairs who never play together.`
                : `${roundCount} rounds fit ${onCourt}, so at least ${onCourt - pairs} partnerships repeat.`}{" "}
              {suggested} rounds gives room for everyone to partner with everyone once.
            </p>
          )}
        </div>
      ) : (
        <button type="button" className="mt-1 py-3 text-sm font-medium text-primary" onClick={() => setDetails(true)}>
          See details
        </button>
      )}
    </div>
  )
}
