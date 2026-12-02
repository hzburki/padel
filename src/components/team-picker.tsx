import { Hand, Plus, Shuffle, X } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { PickSheet } from "@/components/ui/pick-sheet"
import { clearSlot, fillSlot, fitTeams, randomTeams, unteamed, type TeamSlots } from "@/lib/tournament"

// The Team Americano step of setup. First Random teams or Pick teams; then a
// card per team, two slots each. × takes a player out; an empty slot opens
// a list of the players in no team. `teams` is null until one is chosen.
// While `pairProblem` stands (an odd count), Random, Pick and Shuffle make no
// teams: the first press shows it, and it stays until the problem is gone.
export function TeamPicker({
  names,
  teams,
  pairProblem,
  onChange,
}: {
  names: string[]
  teams: TeamSlots | null
  pairProblem: string | null
  onChange: (teams: TeamSlots | null) => void
}) {
  const [picking, setPicking] = useState<{ card: number; slot: 0 | 1 } | null>(null)
  const [tried, setTried] = useState(false)
  // Gone once the count is even, so the next odd count waits for a press again.
  if (tried && pairProblem === null) setTried(false)

  const makeTeams = (make: () => TeamSlots) => (pairProblem === null ? onChange(make()) : setTried(true))
  const problem = tried && pairProblem !== null && (
    <p role="alert" className="mt-2 px-1 text-sm font-medium text-destructive">
      {pairProblem}
    </p>
  )

  if (teams === null) {
    return (
      <>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="lg" className="text-primary" onClick={() => makeTeams(() => randomTeams(names))}>
            <Shuffle aria-hidden strokeWidth={2.5} />
            Random teams
          </Button>
          <Button variant="secondary" size="lg" className="text-primary" onClick={() => makeTeams(() => fitTeams([], names))}>
            <Hand aria-hidden strokeWidth={2.5} />
            Pick teams
          </Button>
        </div>
        {problem}
      </>
    )
  }

  return (
    <>
      <ol className="space-y-2">
        {teams.map((pair, card) => (
          <li key={card} className="rounded-3xl bg-card p-2 shadow-[inset_0_0_0_1.5px_var(--border)]">
            <p className="px-2 pt-1 pb-2 text-sm font-semibold text-muted-foreground">Team {card + 1}</p>
            <div className="grid grid-cols-2 gap-2">
              {pair.map((name, slot) =>
                name === null ? (
                  <button
                    key={slot}
                    type="button"
                    aria-label={`Pick a player for team ${card + 1}`}
                    onClick={() => setPicking({ card, slot: slot as 0 | 1 })}
                    className="flex h-12 items-center justify-center rounded-2xl border-2 border-dashed border-border text-primary active:scale-[0.98]"
                  >
                    <Plus className="size-5" strokeWidth={2.75} aria-hidden />
                  </button>
                ) : (
                  <span key={slot} className="flex h-12 min-w-0 items-center rounded-2xl bg-secondary pl-3">
                    <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                    <button
                      type="button"
                      aria-label={`Take ${name} out of team ${card + 1}`}
                      onClick={() => onChange(clearSlot(teams, card, slot as 0 | 1))}
                      className="flex h-12 w-10 shrink-0 items-center justify-center rounded-r-2xl text-muted-foreground active:text-destructive"
                    >
                      <X className="size-4" strokeWidth={2.5} />
                    </button>
                  </span>
                ),
              )}
            </div>
          </li>
        ))}
      </ol>
      <Button variant="ghost" className="mt-1 h-12 w-full text-base font-medium text-primary" onClick={() => makeTeams(() => randomTeams(names))}>
        <Shuffle aria-hidden strokeWidth={2.5} />
        Shuffle
      </Button>
      {problem}

      <PickSheet
        open={picking !== null}
        onClose={() => setPicking(null)}
        title={picking ? `Team ${picking.card + 1}` : ""}
        options={unteamed(teams, names).map((n) => [n, n] as const)}
        onPick={(name) => picking && onChange(fillSlot(teams, picking.card, picking.slot, name))}
        emptyLabel="Everyone is in a team"
      />
    </>
  )
}
