export const MAX_EXCEL_IMPORT_BYTES = 32 * 1024 * 1024

export function validateExcelImportFile(file: { name: string; size: number }): void {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) throw new Error('صيغة الملف غير مدعومة')
  if (!Number.isSafeInteger(file.size) || file.size <= 0) throw new Error('ملف الاستيراد فارغ أو غير صالح')
  if (file.size > MAX_EXCEL_IMPORT_BYTES) throw new Error('الحد الأقصى لحجم الملف 32 ميجابايت')
}

export function createExcelImportSelection() {
  let current = 0
  return {
    begin: () => ++current,
    isCurrent: (token: number) => token === current,
  }
}
