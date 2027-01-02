import { PrescriptionPrivacyNotice } from './PrescriptionPrivacyNotice'

export function AiPrescriptionScanner({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <PrescriptionPrivacyNotice open={open} onClose={onClose} title="مراجعة الوصفات والتحاليل" />
}

export default AiPrescriptionScanner
