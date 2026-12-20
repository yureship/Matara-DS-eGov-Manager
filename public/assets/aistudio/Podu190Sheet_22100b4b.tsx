import React, { useMemo } from 'react';
import { trText, type Lang } from '../lib/i18n.ts';
import {
  buildPodu190Ledger,
  paginatePodu190Rows,
  PODU190_ROWS_PER_PAGE,
} from '../lib/podu190Export.ts';
import type { LeaveRequest, StaffUser } from '../types/leave.ts';

interface Podu190SheetProps {
  officer: StaffUser;
  requests: LeaveRequest[];
  year: number;
  rowsPerPage?: number;
  isBulkPage?: boolean;
  lang?: Lang;
}

function fmtTotal(n: number): string {
  if (!n) return '';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export const Podu190Sheet: React.FC<Podu190SheetProps> = ({
  officer,
  requests,
  year,
  rowsPerPage = PODU190_ROWS_PER_PAGE,
  isBulkPage = false,
  lang = 'en',
}) => {
  const ledger = useMemo(
    () => buildPodu190Ledger(officer, requests, year, lang),
    [officer, requests, year, lang]
  );

  const pages = useMemo(
    () => paginatePodu190Rows(ledger.rows, rowsPerPage),
    [ledger.rows, rowsPerPage]
  );

  return (
    <>
      {pages.map((pageRows, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === pages.length - 1;
        const blankRowsCount = Math.max(0, rowsPerPage - pageRows.length);
        const needsBreakAfter = isBulkPage || !isLastPage;

        return (
          <div
            key={`${officer.id}-page-${pageIndex + 1}`}
            className={`podu190-sheet bg-white text-black px-8 py-6 ${
              needsBreakAfter ? 'podu190-page-break border-b-4 border-slate-200 print:border-b-0' : ''
            }`}
          >
            {/* Top-Right Official Box "190 පොදු ආකෘති පත්‍රය" */}
            <div className="flex items-start justify-between">
              <div className="text-[11px] font-medium text-slate-600 print:text-black">
                {pages.length > 1 ? `පිටුව ${pageIndex + 1} / ${pages.length} · Page ${pageIndex + 1} of ${pages.length}` : ''}
              </div>
              <div className="border border-black px-4 py-1 text-xs font-bold tracking-tight text-black">
                190 පොදු ආකෘති පත්‍රය
              </div>
            </div>

            {/* Centered Bilingual Title Matching Official Form */}
            <div className="text-center mt-1.5 mb-4">
              <h1 className="text-xl font-bold text-black leading-tight">නිවාඩු ලේඛනය</h1>
              <p className="text-base font-bold tracking-wide text-black mt-0.5">LEAVE REGISTER</p>
            </div>

            {/* Name, Date of First Appointment, Designation Header Grid (Official Form 190) */}
            <div className="grid grid-cols-12 gap-x-8 gap-y-2.5 text-xs mb-3.5">
              <div className="col-span-7">
                <div className="font-medium text-black">නම (Name)</div>
                <div className="border-b border-dotted border-black pt-0.5 pb-0.5 min-h-[20px] font-bold text-[13px] text-black">
                  {officer.fullName}
                </div>
              </div>
              <div className="col-span-5">
                <div className="font-medium text-black">
                  පත්වීම් දිනය (Date of First Appointment)
                </div>
                <div className="border-b border-dotted border-black pt-0.5 pb-0.5 min-h-[20px] font-mono font-bold text-[13px] text-black tabular-nums">
                  {officer.appointmentDate || '\u00A0'}
                </div>
              </div>
              <div className="col-span-7">
                <div className="font-medium text-black">තනතුර (Designation)</div>
                <div className="border-b border-dotted border-black pt-0.5 pb-0.5 min-h-[20px] font-semibold text-black">
                  {trText(officer.designation, lang)}
                </div>
              </div>
            </div>

            {/* Exact 12-Column Form 190 Table */}
            <table className="w-full border-collapse border border-black text-[10px] leading-tight text-black">
              <thead>
                <tr>
                  <th rowSpan={3} className="border border-black px-1.5 py-1 text-center font-bold w-[8.5%]">
                    <div>කවදා සිට</div>
                    <div>From</div>
                  </th>
                  <th rowSpan={3} className="border border-black px-1.5 py-1 text-center font-bold w-[8.5%]">
                    <div>කවදා</div>
                    <div>තෙක්ද</div>
                    <div>To</div>
                  </th>
                  <th colSpan={3} className="border border-black px-1 py-1 text-center font-bold">
                    <div>සම්පූර්ණ පඩි පිට</div>
                    <div>FULL PAY</div>
                  </th>
                  <th rowSpan={2} colSpan={2} className="border border-black px-1 py-1 text-center font-bold w-[11%]">
                    <div>පරිවර්තිත පඩි</div>
                    <div>භාග නිවාඩු</div>
                    <div>Commuted</div>
                    <div>Half Pay</div>
                  </th>
                  <th colSpan={2} className="border border-black px-1 py-1 text-center font-bold w-[11%]">
                    <div>පඩි භාග</div>
                    <div>Half Pay</div>
                  </th>
                  <th colSpan={2} className="border border-black px-1 py-1 text-center font-bold w-[11%]">
                    <div>පඩි රහිත</div>
                    <div>No Pay</div>
                  </th>
                  <th rowSpan={3} className="border border-black px-2 py-1 text-center font-bold w-[29.5%]">
                    <div>නිවාඩු දීමට හේතුව නොහොත්</div>
                    <div>අසනීපයේ ස්වභාවය</div>
                    <div>Reason for Leave or Nature of Sickness</div>
                  </th>
                </tr>
                <tr>
                  <th className="border border-black px-1 py-1 text-center font-bold w-[6.8%]">
                    <div>අනියම්</div>
                    <div>Cas.</div>
                    <div>Vac.</div>
                  </th>
                  <th className="border border-black px-1 py-1 text-center font-bold w-[6.8%]">
                    {isFirstPage ? (
                      <>
                        <div>විවේක</div>
                        <div>Vac.</div>
                      </>
                    ) : (
                      <>
                        <div>වාර්ෂික</div>
                        <div>Annual</div>
                        <div>Vac.</div>
                      </>
                    )}
                  </th>
                  <th className="border border-black px-1 py-1 text-center font-bold w-[6.8%]">
                    <div>ඉකුත් විවේක</div>
                    <div>Lapsed</div>
                    <div>Vac.</div>
                  </th>
                  <th colSpan={2} className="border border-black px-1 py-1 text-center font-bold">
                    <div>මාස</div>
                    <div>Mths.</div>
                  </th>
                  <th colSpan={2} className="border border-black px-1 py-1 text-center font-bold">
                    <div>මාස</div>
                    <div>Mths.</div>
                  </th>
                </tr>
                <tr>
                  <th className="border border-black px-1 py-1 text-center font-bold">
                    <div>දින</div>
                    <div>Days</div>
                  </th>
                  <th className="border border-black px-1 py-1 text-center font-bold">
                    <div>දින</div>
                    <div>Days</div>
                  </th>
                  <th className="border border-black px-1 py-1 text-center font-bold">
                    <div>දින</div>
                    <div>Days</div>
                  </th>
                  <th className="border border-black px-1 py-1 text-center font-bold">
                    <div>මාස</div>
                    <div>Mths.</div>
                  </th>
                  <th className="border border-black px-1 py-1 text-center font-bold">
                    <div>දින</div>
                    <div>Days</div>
                  </th>
                  <th className="border border-black px-1 py-1 text-center font-bold">
                    <div>මාස</div>
                    <div>Mths.</div>
                  </th>
                  <th className="border border-black px-1 py-1 text-center font-bold">
                    <div>දින</div>
                    <div>Days</div>
                  </th>
                  <th className="border border-black px-1 py-1 text-center font-bold">
                    <div>මාස</div>
                    <div>Mths.</div>
                  </th>
                  <th className="border border-black px-1 py-1 text-center font-bold">
                    <div>දින</div>
                    <div>Days</div>
                  </th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {pageRows.map((r) => (
                  <tr key={r.id}>
                    <td className="border border-black px-1 py-1 text-center whitespace-nowrap">{r.from}</td>
                    <td className="border border-black px-1 py-1 text-center whitespace-nowrap">{r.to}</td>
                    <td className="border border-black px-1 py-1 text-center font-semibold">{r.casVacDays}</td>
                    <td className="border border-black px-1 py-1 text-center font-semibold">{r.annualVacDays}</td>
                    <td className="border border-black px-1 py-1 text-center font-semibold">{r.lapsedVacDays}</td>
                    <td className="border border-black px-1 py-1 text-center">{r.commutedMths}</td>
                    <td className="border border-black px-1 py-1 text-center font-semibold">{r.commutedDays}</td>
                    <td className="border border-black px-1 py-1 text-center">{r.halfPayMths}</td>
                    <td className="border border-black px-1 py-1 text-center font-semibold">{r.halfPayDays}</td>
                    <td className="border border-black px-1 py-1 text-center">{r.noPayMths}</td>
                    <td className="border border-black px-1 py-1 text-center font-semibold">{r.noPayDays}</td>
                    <td className="border border-black px-1.5 py-1 text-left font-sans text-[9.5px]">
                      {r.reason}
                    </td>
                  </tr>
                ))}

                {/* Blank ruled register rows matching Legal General 190 sheet (26 rows per Legal page) */}
                {Array.from({ length: blankRowsCount }).map((_, idx) => (
                  <tr key={`blank-${pageIndex}-${idx}`}>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                    <td className="border border-black px-1 py-2">&nbsp;</td>
                  </tr>
                ))}

                {/* Grand Year-End Column Totals Row on final page when entries exist */}
                {isLastPage && ledger.rows.length > 0 && (
                  <tr className="font-bold">
                    <td colSpan={2} className="border border-black px-1.5 py-1.5 text-center font-sans">
                      එකතුව / Total
                    </td>
                    <td className="border border-black px-1 py-1.5 text-center">
                      {fmtTotal(ledger.totals.casVacDays)}
                    </td>
                    <td className="border border-black px-1 py-1.5 text-center">
                      {fmtTotal(ledger.totals.annualVacDays)}
                    </td>
                    <td className="border border-black px-1 py-1.5 text-center">
                      {fmtTotal(ledger.totals.lapsedVacDays)}
                    </td>
                    <td className="border border-black px-1 py-1.5 text-center">
                      {ledger.totals.commutedMths || ''}
                    </td>
                    <td className="border border-black px-1 py-1.5 text-center">
                      {fmtTotal(ledger.totals.commutedDays)}
                    </td>
                    <td className="border border-black px-1 py-1.5 text-center">
                      {ledger.totals.halfPayMths || ''}
                    </td>
                    <td className="border border-black px-1 py-1.5 text-center">
                      {fmtTotal(ledger.totals.halfPayDays)}
                    </td>
                    <td className="border border-black px-1 py-1.5 text-center">
                      {ledger.totals.noPayMths || ''}
                    </td>
                    <td className="border border-black px-1 py-1.5 text-center">
                      {fmtTotal(ledger.totals.noPayDays)}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-left font-sans text-[10px]">
                      &nbsp;
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Footer Note Matching Official Legal PDF */}
            <div className="mt-2 text-center text-[10px] text-black leading-snug">
              <p>සටහන: වර්ෂය අවසානයේ එක් එක් තීරුවේ එකතුව ගණනය කළ යුතුය.</p>
              <p>N.B. - The columns should be totalled at the end of each year.</p>
            </div>

            {/* Special Note label & entered text on the final page matching PDF bottom layout */}
            {isLastPage && (
              <div className="mt-2 text-[10.5px] text-black pt-0.5">
                {ledger.customSpecialNote ? (
                  <>
                    <span className="font-bold">විශේෂ සටහන් (Special Note): </span>
                    <span className="whitespace-pre-wrap">{ledger.customSpecialNote}</span>
                  </>
                ) : (
                  <span>විශේෂ සටහන් (Special Note)</span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};
