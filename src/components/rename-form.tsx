import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { renameProblems, repeatedNames } from "@/lib/tournament"
import type { Tournament } from "@/lib/types"
import { NameTaken } from "./name-taken"

// Edit the tournament's name and its players' names, shown in a sheet.
// Once the tournament is finished only its own name can change.
export function RenameForm({
  tournament,
  onSave,
}: {
  tournament: Tournament
  onSave: (name: string, playerNames: string[]) => void
}) {
  const [name, setName] = useState(tournament.name)
  const [playerNames, setPlayerNames] = useState(tournament.players.map((p) => p.name))
  const problems = renameProblems(tournament, name, playerNames)
  const locked = tournament.finished
  const repeated = locked ? new Set<number>() : repeatedNames(playerNames)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (problems.length === 0) onSave(name, playerNames)
      }}
    >
      <p className="text-2xl type-display">Edit names</p>

      <label className="mt-4 mb-2 block px-1 text-sm font-semibold text-muted-foreground" htmlFor="tournament-name">
        Tournament
      </label>
      <Input
        id="tournament-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />

      <p className="mt-5 mb-2 px-1 text-sm font-semibold text-muted-foreground">Players</p>
      {locked && (
        <p className="mb-2 px-1 text-sm text-muted-foreground">
          Player names can't be changed once a tournament is finished.
        </p>
      )}
      <div className="space-y-2">
        {playerNames.map((n, i) => (
          <div key={tournament.players[i].id}>
            {/* In a Team Americano the partners sit under their team's number. */}
            {tournament.players[i].team !== undefined && tournament.players[i].team !== tournament.players[i - 1]?.team && (
              <p className={`mb-2 px-1 text-sm font-semibold text-muted-foreground ${i > 0 ? "mt-4" : ""}`}>
                Team {tournament.players[i].team}
              </p>
            )}
            <Input
              value={n}
              disabled={locked}
              aria-label={`Player ${i + 1}`}
              onChange={(e) => setPlayerNames((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
              autoCapitalize="words"
              aria-invalid={repeated.has(i)}
            />
            {repeated.has(i) && <NameTaken name={n} />}
          </div>
        ))}
      </div>

      {problems.length > 0 && <p className="mt-4 text-center text-sm text-muted-foreground">{problems[0]}</p>}
      <Button type="submit" size="lg" className="mt-4" disabled={problems.length > 0}>
        Save names
      </Button>
    </form>
  )
}
