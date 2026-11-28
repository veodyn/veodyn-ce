export interface NewQueryProposal {
  name: string
  description: string
  sql: string
  datasetTable?: string
  vizChoiceId: string
  vizOptions: Record<string, unknown>
}
