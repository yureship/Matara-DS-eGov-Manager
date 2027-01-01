export function downloadFullOfficeJsonBackup(payload: Record<string, unknown>, officeId: string) {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DS_Full_Backup_${officeId}_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadFullOfficeExcelBackup(
  sheets: Array<{ name: string; rows: Array<Record<string, unknown>> }>,
  officeId: string
) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const cleanRows =
      s.rows.length > 0
        ? s.rows.map((r) => {
            const flat: Record<string, string | number | boolean> = {};
            Object.entries(r).forEach(([k, v]) => {
              flat[k] =
                typeof v === 'object' && v !== null
                  ? JSON.stringify(v)
                  : ((v as string | number | boolean) ?? '');
            });
            return flat;
          })
        : [{ status: 'No records' }];
    const ws = XLSX.utils.json_to_sheet(cleanRows);
    XLSX.utils.book_append_sheet(wb, ws, s.name.replace(/[\\/?*[\]:]/g, '').slice(0, 30) || 'Sheet');
  }
  XLSX.writeFile(wb, `DS_Full_Backup_${officeId}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
