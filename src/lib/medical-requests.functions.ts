import { createServerFn } from '@tanstack/react-start'
import { submitSchema } from './medical-request-schema'

export const submitMedicalRequest = createServerFn({ method: 'POST' })
  .validator((raw: unknown) => submitSchema.parse(raw))
  .handler(async ({ data }) => {
    const { submitMedicalRequestServer } = await import('./medical-requests.server')
    return submitMedicalRequestServer(data)
  })
