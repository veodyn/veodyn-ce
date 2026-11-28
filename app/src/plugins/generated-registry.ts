import { register as register_example } from './example'

export const PLUGIN_PACKAGES: Record<string, () => void> = {
  'example': register_example,
}
