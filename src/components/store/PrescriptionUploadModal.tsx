import { PrescriptionPrivacyNotice } from './PrescriptionPrivacyNotice'

export function PrescriptionUploadModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <PrescriptionPrivacyNotice open={open} onClose={onClose} title="مراجعة الوصفة الطبية" />
}
