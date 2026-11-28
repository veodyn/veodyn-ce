import type { StateCreator } from 'zustand'
import type { MockDataState } from './mock-data-store'

export type ContributedSlices = Record<never, never>

export const createContributedSlices: StateCreator<MockDataState, [], [], ContributedSlices> = () => ({})
