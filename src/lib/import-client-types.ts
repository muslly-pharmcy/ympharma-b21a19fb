import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/integrations/supabase/types'

type ImportJob = Database['public']['Tables']['catalog_import_jobs']
type ImportScopeColumns = { organization_id: string; import_kind: 'sbdma' | 'invoice_ocr' }

// Candidate workflow contracts already used by the application. This overlay
// neither installs them in the database nor changes the client's credentials.
type ImportDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Tables' | 'Functions'> & {
    Tables: Omit<Database['public']['Tables'], 'catalog_import_jobs'> & {
      catalog_import_jobs: Omit<ImportJob, 'Row' | 'Insert' | 'Update'> & {
        Row: ImportJob['Row'] & ImportScopeColumns
        Insert: ImportJob['Insert'] & ImportScopeColumns
        Update: ImportJob['Update'] & Partial<ImportScopeColumns>
      }
    }
    Functions: Database['public']['Functions'] & {
      create_ocr_purchase_draft_candidate: {
        Args: {
          p_user: string; p_org: string; p_job: string; p_supplier: string
          p_warehouse: string; p_currency: string; p_notes: string | null
        }
        Returns: Json
      }
      preview_sbdma_price_review_candidate: {
        Args: { p_reviewer: string; p_org: string; p_job: string }
        Returns: Json
      }
    }
  }
}

export function asImportClient(client: SupabaseClient<Database>): SupabaseClient<ImportDatabase> {
  return client as unknown as SupabaseClient<ImportDatabase>
}