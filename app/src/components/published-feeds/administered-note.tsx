export const ADMINISTERED_NOTE =
  'Publishing is administered. An administrator declares what this instance serves.'

export function AdministeredNote() {
  return <p className="text-sm text-muted-foreground">{ADMINISTERED_NOTE}</p>
}
