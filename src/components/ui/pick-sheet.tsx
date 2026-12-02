import { Search } from "lucide-react"
import { useState } from "react"
import { Input } from "./input"
import { Sheet } from "./sheet"

// Pick one from a list in a sheet. A search field above narrows the list;
// tapping an option picks it and closes the sheet.
export function PickSheet<T extends string>({
  open,
  onClose,
  title,
  options,
  onPick,
  searchLabel = "Search",
  emptyLabel = "Nothing to pick",
  noMatchLabel = "No match",
}: {
  open: boolean
  onClose: () => void
  title: string
  options: readonly (readonly [value: T, label: string])[]
  onPick: (value: T) => void
  searchLabel?: string
  emptyLabel?: string // when there are no options at all
  noMatchLabel?: string // when the search leaves none
}) {
  const [query, setQuery] = useState("")
  const close = () => {
    setQuery("")
    onClose()
  }
  const wanted = query.trim().toLocaleLowerCase()
  const shown = options.filter(([, label]) => label.toLocaleLowerCase().includes(wanted))

  return (
    <Sheet open={open} onClose={close}>
      <p className="text-2xl type-display">{title}</p>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          aria-label={searchLabel}
          placeholder={searchLabel}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-12"
        />
      </div>
      <ul className="mt-2 flex flex-col">
        {shown.map(([value, label]) => (
          <li key={value}>
            <button
              type="button"
              className="flex h-14 w-full items-center rounded-2xl px-4 text-left text-[1.0625rem] font-medium active:bg-secondary"
              onClick={() => {
                onPick(value)
                close()
              }}
            >
              {label}
            </button>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="flex h-14 items-center px-4 text-muted-foreground">{options.length === 0 ? emptyLabel : noMatchLabel}</li>
        )}
      </ul>
    </Sheet>
  )
}
