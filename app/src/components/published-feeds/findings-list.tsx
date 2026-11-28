import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import type { PublishFinding } from '@/types/published-feed'

interface Rule {
  ruleId: string
  severity: string
  title: string
  locators: string[]
  occurrenceCount: number
}

export function groupByRule(findings: PublishFinding[]): Rule[] {
  const byRule = new Map<string, Rule>()
  for (const finding of findings) {
    const existing = byRule.get(finding.ruleId)
    if (existing) {
      if (finding.locator) existing.locators.push(finding.locator)
      existing.occurrenceCount = Math.max(existing.occurrenceCount, finding.occurrenceCount)
      continue
    }
    byRule.set(finding.ruleId, {
      ruleId: finding.ruleId,
      severity: finding.severity,
      title: finding.title,
      locators: finding.locator ? [finding.locator] : [],
      occurrenceCount: finding.occurrenceCount,
    })
  }
  return [...byRule.values()]
}

export function occurrenceLabel(shown: number, total: number): string {
  if (total > shown) return `showing ${shown} of ${total} occurrences`
  const counted = total > 0 ? total : shown
  return `${counted} ${counted === 1 ? 'occurrence' : 'occurrences'}`
}

export function FindingsList({ findings }: { findings: PublishFinding[] }) {
  const rules = groupByRule(findings)
  if (rules.length === 0) return null
  return (
    <ul className="space-y-2">
      {rules.map((rule) => (
        <li key={rule.ruleId} className="rounded-md border p-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium">{rule.title}</span>
            <span className="font-mono text-xs text-muted-foreground">{rule.ruleId}</span>
          </div>
          {rule.locators.length > 0 && (
            <Collapsible>
              <CollapsibleTrigger className="mt-1 text-xs text-muted-foreground hover:text-foreground">
                {occurrenceLabel(rule.locators.length, rule.occurrenceCount)}
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="mt-1 space-y-0.5">
                  {rule.locators.map((locator, index) => (
                    <li key={`${rule.ruleId}-${index}`} className="font-mono text-xs text-muted-foreground">
                      {locator}
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )}
        </li>
      ))}
    </ul>
  )
}
