import { Clock, Scale, UserMinus, UserPlus } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  addPlayerProblems,
  addTeamProblems,
  cannotChangePlayers,
  cleanPlayerName,
  MIN_PLAYERS,
  removePlayerProblems,
  removeTeamProblems,
  howLongAfterAdd,
  howLongAfterAddTeam,
  howLongAfterRemove,
  howLongAfterRemoveTeam,
  teamNames,
  type HowLong,
  type HowLongChoices,
} from "@/lib/tournament"
import type { Player, PlayerId, Tournament } from "@/lib/types"
import { LeftBadge } from "./left-badge"

// The players of a running tournament, shown in a sheet: remove on each
// player still in, a field to add one. Before either, the organiser picks
// how long to play on, and for a leaver how their points count.
export function PlayersForm({
  tournament,
  onAdd,
  onRemove,
}: {
  tournament: Tournament
  onAdd: (name: string, howLong: HowLong) => void
  onRemove: (id: PlayerId, howLong: HowLong, scaleUp: boolean) => void
}) {
  const [name, setName] = useState("")
  const [howLong, setHowLong] = useState<HowLong>("sameMatches")
  const [leaving, setLeaving] = useState<Player | null>(null)
  const stop = cannotChangePlayers(tournament)

  if (leaving) {
    return (
      <RemoveStep
        name={leaving.name}
        problems={removePlayerProblems(tournament)}
        choices={() => howLongAfterRemove(tournament, leaving.id)}
        onCancel={() => setLeaving(null)}
        onRemove={(h, scaleUp) => onRemove(leaving.id, h, scaleUp)}
      />
    )
  }

  const typed = name.trim() !== ""
  const problems = addPlayerProblems(tournament, name)
  // Remove is not offered once only the fewest that can play are left.
  const canRemove = !stop && tournament.players.filter((p) => !p.left).length > MIN_PLAYERS

  return (
    <form
      data-fits
      onSubmit={(e) => {
        e.preventDefault()
        if (problems.length === 0) onAdd(name, howLong)
      }}
    >
      <p className="text-2xl type-display">Players</p>
      {!stop && (
        <p className="mt-1 text-muted-foreground">
          {canRemove ? (
            <>
              Add someone below, or tap <UserMinus aria-label="remove" className="inline size-4.5 align-[-3px] text-destructive" /> to
              remove them.
            </>
          ) : (
            "Add someone below."
          )}
        </p>
      )}

      <ul className="mt-4 divide-y overflow-hidden rounded-3xl border-[1.5px] bg-card">
        {tournament.players.map((p) => (
          <li key={p.id} className="flex min-h-13 items-center gap-2 pl-4 font-medium">
            <span className={`truncate ${p.left ? "text-muted-foreground" : ""}`}>{p.name}</span>
            {p.left && <LeftBadge />}
            {!p.left && canRemove && (
              <button
                type="button"
                aria-label={`Remove ${p.name}`}
                onClick={() => setLeaving(p)}
                className="ml-auto flex size-13 shrink-0 items-center justify-center text-destructive active:bg-muted"
              >
                <UserMinus className="size-5" />
              </button>
            )}
          </li>
        ))}
      </ul>

      {stop ? (
        <p className="mt-4 text-center text-sm text-muted-foreground">{stop}</p>
      ) : (
        <>
          <label className="mt-5 mb-2 block px-1 text-sm font-semibold text-muted-foreground" htmlFor="new-player">
            Add a player
          </label>
          <Input
            id="new-player"
            value={name}
            placeholder="Name"
            onChange={(e) => setName(e.target.value)}
            autoCapitalize="words"
            enterKeyHint="done"
            aria-invalid={typed && problems.length > 0}
          />
          {typed && problems.length > 0 && (
            <p role="alert" className="mt-1.5 px-1 text-sm font-medium text-destructive">
              {problems[0]}
            </p>
          )}

          {typed && (
            <HowLongChoice value={howLong} onChange={setHowLong} choices={howLongAfterAdd(tournament)} />
          )}

          <Button type="submit" size="lg" className="mt-4" disabled={problems.length > 0}>
            <UserPlus className="size-5" />
            {typed ? `Add ${cleanPlayerName(name)}` : "Add"}
          </Button>
        </>
      )}
    </form>
  )
}

// The teams of a running Team Americano, shown in a sheet in place of the
// players: players come and go two at a time. Remove on each team still in,
// two fields to add one.
export function TeamsForm({
  tournament,
  onAdd,
  onRemove,
}: {
  tournament: Tournament
  onAdd: (names: [string, string], howLong: HowLong) => void
  onRemove: (team: number, howLong: HowLong, scaleUp: boolean) => void
}) {
  const [names, setNames] = useState<[string, string]>(["", ""])
  const [howLong, setHowLong] = useState<HowLong>("sameMatches")
  const [leaving, setLeaving] = useState<number | null>(null)
  const stop = cannotChangePlayers(tournament)
  const nameOf = teamNames(tournament.players)
  // Each team once, in the order of the player list, with whether it left.
  const teams = [...new Map(tournament.players.map((p) => [p.team!, p.left !== undefined])).entries()]

  if (leaving !== null) {
    return (
      <RemoveStep
        name={nameOf.get(leaving) ?? ""}
        problems={removeTeamProblems(tournament)}
        choices={() => howLongAfterRemoveTeam(tournament, leaving)}
        onCancel={() => setLeaving(null)}
        onRemove={(h, scaleUp) => onRemove(leaving, h, scaleUp)}
      />
    )
  }

  const typed = names.some((n) => n.trim() !== "")
  const problems = addTeamProblems(tournament, names)
  // Remove is not offered once only 2 teams are left.
  const canRemove = !stop && teams.filter(([, left]) => !left).length > 2

  return (
    <form
      data-fits
      onSubmit={(e) => {
        e.preventDefault()
        if (problems.length === 0) onAdd(names, howLong)
      }}
    >
      <p className="text-2xl type-display">Teams</p>
      {!stop && (
        <p className="mt-1 text-muted-foreground">
          {canRemove ? (
            <>
              Add a team below, or tap <UserMinus aria-label="remove" className="inline size-4.5 align-[-3px] text-destructive" /> to
              remove one.
            </>
          ) : (
            "Add a team below."
          )}
        </p>
      )}

      <ul className="mt-4 divide-y overflow-hidden rounded-3xl border-[1.5px] bg-card">
        {teams.map(([team, left]) => (
          <li key={team} className="flex min-h-13 items-center gap-2 pl-4 font-medium">
            <span className={`truncate ${left ? "text-muted-foreground" : ""}`}>{nameOf.get(team)}</span>
            {left && <LeftBadge />}
            {!left && canRemove && (
              <button
                type="button"
                aria-label={`Remove ${nameOf.get(team)}`}
                onClick={() => setLeaving(team)}
                className="ml-auto flex size-13 shrink-0 items-center justify-center text-destructive active:bg-muted"
              >
                <UserMinus className="size-5" />
              </button>
            )}
          </li>
        ))}
      </ul>

      {stop ? (
        <p className="mt-4 text-center text-sm text-muted-foreground">{stop}</p>
      ) : (
        <>
          <p className="mt-5 mb-2 px-1 text-sm font-semibold text-muted-foreground">Add a team</p>
          <div className="grid grid-cols-2 gap-2">
            {names.map((n, i) => (
              <Input
                key={i}
                value={n}
                placeholder={i === 0 ? "Name" : "Partner"}
                aria-label={i === 0 ? "New team, first player" : "New team, partner"}
                onChange={(e) => setNames((all) => all.map((x, j) => (j === i ? e.target.value : x)) as [string, string])}
                autoCapitalize="words"
                enterKeyHint={i === 0 ? "next" : "done"}
              />
            ))}
          </div>
          {typed && problems.length > 0 && (
            <p role="alert" className="mt-1.5 px-1 text-sm font-medium text-destructive">
              {problems[0]}
            </p>
          )}

          {typed && (
            <HowLongChoice value={howLong} onChange={setHowLong} choices={howLongAfterAddTeam(tournament)} />
          )}

          <Button type="submit" size="lg" className="mt-4" disabled={problems.length > 0}>
            <UserPlus className="size-5" />
            {problems.length === 0 ? `Add ${names.map(cleanPlayerName).join(" & ")}` : "Add"}
          </Button>
        </>
      )}
    </form>
  )
}

// Asks how long to play on and how the leaver's points count, then removes
// the player or team called `name`.
function RemoveStep({
  name,
  problems,
  choices,
  onCancel,
  onRemove,
}: {
  name: string
  problems: string[]
  choices: () => HowLongChoices
  onCancel: () => void
  onRemove: (howLong: HowLong, scaleUp: boolean) => void
}) {
  const [howLong, setHowLong] = useState<HowLong>("sameMatches")
  const [scaleUp, setScaleUp] = useState(true)

  return (
    <div>
      <p className="text-2xl type-display">Remove {name}?</p>
      <p className="mt-1 text-muted-foreground">Their scores stay. Back later? They start from 0.</p>

      {problems.length > 0 ? (
        <p role="alert" className="mt-4 rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          {problems[0]}
        </p>
      ) : (
        <>
          <HowLongChoice value={howLong} onChange={setHowLong} choices={choices()} />
          <Choice
            question="Their points?"
            value={scaleUp ? "scaleUp" : "asScored"}
            onChange={(v) => setScaleUp(v === "scaleUp")}
            options={[
              { value: "scaleUp", label: "Scale up" },
              { value: "asScored", label: "Keep as scored" },
            ]}
          />
        </>
      )}

      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="ghost" size="lg" className="px-3" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="destructive"
          size="lg"
          className="px-3"
          disabled={problems.length > 0}
          onClick={() => onRemove(howLong, scaleUp)}
        >
          Remove
        </Button>
      </div>
    </div>
  )
}

// How long to play on after someone comes or goes, as two cards: the rounds
// each leaves, what that does to the time, and whether everyone ends on the
// same number of matches. Same time keeps the rounds; Same matches changes
// them, which takes longer (or ends sooner when fewer play).
function HowLongChoice({
  value,
  onChange,
  choices,
}: {
  value: HowLong
  onChange: (value: HowLong) => void
  choices: HowLongChoices
}) {
  const { sameTime, sameMatches } = choices
  const change = sameMatches.rounds - sameTime.rounds
  const rounds = (n: number) => `${n} ${n === 1 ? "round" : "rounds"}`
  // When both end level, the long line says nothing that tells them apart.
  const bothEven = sameTime.even && sameMatches.even
  const matches = (even: boolean) =>
    bothEven ? "Matches stay equal" : even ? "Everyone plays the same number of matches" : "Some play fewer matches"
  const cards = [
    { value: "sameTime" as const, icon: Clock, label: "Same time", ...sameTime, time: "Ends on time" },
    {
      value: "sameMatches" as const,
      icon: Scale,
      label: "Same matches",
      ...sameMatches,
      time: change > 0 ? `+${rounds(change)} · takes longer` : change < 0 ? `−${rounds(-change)} · ends sooner` : "Ends on time",
    },
  ]

  return (
    <>
      <p className="mt-5 mb-2 px-1 text-sm font-semibold text-muted-foreground">How long to play?</p>
      <div className="grid grid-cols-2 gap-2">
        {cards.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={value === c.value}
            onClick={() => onChange(c.value)}
            className="flex flex-col rounded-2xl border-[1.5px] bg-card px-4 py-3 text-left aria-pressed:border-primary aria-pressed:shadow-[inset_0_0_0_1px_var(--primary)]"
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <c.icon className="size-4 text-primary" aria-hidden strokeWidth={2.5} />
              {c.label}
            </span>
            <span className="mt-1 block text-[1.75rem] leading-none type-display">{c.rounds}</span>
            <span className="block text-sm text-muted-foreground">{c.rounds === 1 ? "round left" : "rounds left"}</span>
            <span className="mt-1.5 block text-sm font-semibold text-primary">{c.time}</span>
            <span className="mt-1.5 block text-sm leading-snug">{matches(c.even)}</span>
          </button>
        ))}
      </div>
    </>
  )
}

// Two options side by side, each a card.
function Choice<T extends string>({
  question,
  value,
  onChange,
  options,
}: {
  question: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <>
      <p className="mt-5 mb-2 px-1 text-sm font-semibold text-muted-foreground">{question}</p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className="rounded-2xl border-[1.5px] bg-card px-4 py-3 text-left aria-pressed:border-primary aria-pressed:shadow-[inset_0_0_0_1px_var(--primary)]"
          >
            <span className="block text-sm font-semibold">{o.label}</span>
          </button>
        ))}
      </div>
    </>
  )
}
