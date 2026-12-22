import React from 'react';
import { X, Printer, ShieldCheck } from 'lucide-react';
import { trText, type Lang } from '../lib/i18n.ts';
import type { LeaveRequest } from '../types/leave.ts';
import { DigitalQrApprovalStamp } from '../../../components/DigitalQrApprovalStamp.tsx';

interface LeaveAdviceModalProps {
  request: LeaveRequest;
  lang?: Lang;
  officeName?: string;
  officeId?: string;
  districtId?: string;
  onClose: () => void;
}

export const LeaveAdviceModal: React.FC<LeaveAdviceModalProps> = ({
  request,
  lang = 'en',
  officeName = 'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · Matara Divisional Secretariat',
  officeId = 'MATARA_KS',
  districtId = 'MATARA',
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 shadow-2xl rounded-2xl w-full max-w-2xl overflow-hidden print-only-sheet my-8">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between no-print">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Official Paperless Leave Advice · {request.refNumber}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152a45] rounded-lg transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-8 space-y-6 text-slate-900">
          <div className="text-center border-b border-slate-300 pb-5">
            <p className="text-xs font-semibold text-slate-600">
              ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය · Democratic Socialist Republic of Sri Lanka
            </p>
            <h2 className="font-display text-xl font-bold mt-1">
              {officeName}
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Paperless Leave Advice (Establishments Code Chapter XII — General 125 Equivalent)
            </p>
          </div>

          <div className="flex flex-wrap justify-between gap-4 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div>
              <span className="text-slate-500 block">Reference Number</span>
              <span className="font-semibold text-slate-900">{request.refNumber}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Status</span>
              <span className="font-semibold text-slate-900">{request.status}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Verification Code</span>
              <span className="font-semibold text-slate-900">{request.verificationCode}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3 gap-x-6 text-sm">
            <div>
              <span className="text-xs text-slate-500 block">Officer Name</span>
              <span className="font-medium">{request.employeeName}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Employee Code & Designation</span>
              <span className="font-medium font-mono">{request.employeeCode}</span> · <span>{trText(request.designation, lang)}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Division / Branch</span>
              <span className="font-medium">{trText(request.division, lang)}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Leave Type</span>
              <span className="font-medium">{request.leaveType}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Period</span>
              <span className="font-mono font-medium tabular-nums">
                {request.startDate} to {request.endDate}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Net Working Days</span>
              <span className="font-mono font-semibold tabular-nums">
                {request.workingDays} days
                {request.halfDayEdge === 'START_AFTERNOON' && (
                  <span className="font-sans text-xs font-normal text-slate-600 ml-1.5">
                    (Starts Afternoon · -0.5d)
                  </span>
                )}
                {request.halfDayEdge === 'END_MORNING' && (
                  <span className="font-sans text-xs font-normal text-slate-600 ml-1.5">
                    (Reports Afternoon on Return Date · -0.5d)
                  </span>
                )}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Covering / Acting Officer</span>
              <span className="font-medium">{request.coveringOfficerName || 'Not specified'}</span>
            </div>
            {request.medicalCertRef && (
              <div>
                <span className="text-xs text-slate-500 block">Medical Certificate Reference</span>
                <span className="font-mono font-medium">{request.medicalCertRef}</span>
              </div>
            )}
            {(request.dutyLetterName || request.hasDutyLetter) && (
              <div>
                <span className="text-xs text-slate-500 block">Attached Official Duty Letter</span>
                <span className="font-mono font-medium">{request.dutyLetterName || 'Official Duty Letter Attached'}</span>
              </div>
            )}
            {(request.medicalLetterName || request.hasMedicalLetter) && (
              <div>
                <span className="text-xs text-slate-500 block">Attached Doctor Letter / MC</span>
                <span className="font-mono font-medium">{request.medicalLetterName || 'Doctor Letter Attached'}</span>
              </div>
            )}
            <div className="sm:col-span-2">
              <span className="text-xs text-slate-500 block">Reason Stated</span>
              <p className="text-sm mt-0.5">{trText(request.reason, lang)}</p>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-2 text-slate-800 font-semibold">
              <ShieldCheck className="w-4 h-4 text-[#1E3A5F]" />
              <span>Digital Authorization Trail</span>
            </div>
            <p>Applied: <span className="font-mono">{request.createdAt.slice(0, 19).replace('T', ' ')}</span></p>
            {request.recommendedBy && (
              <p>
                Recommended by: <span className="font-medium text-slate-800">{request.recommendedBy}</span> on{' '}
                <span className="font-mono">{request.recommendedAt?.slice(0, 19).replace('T', ' ')}</span>
              </p>
            )}
            {request.reviewedBy && (
              <p>
                Final Decision by: <span className="font-medium text-slate-800">{request.reviewedBy}</span> on{' '}
                <span className="font-mono">{request.reviewedAt?.slice(0, 19).replace('T', ' ')}</span>
                {request.reviewNote ? ` — "${request.reviewNote}"` : ''}
              </p>
            )}
          </div>

          {request.status === 'APPROVED' && (
            <DigitalQrApprovalStamp
              verifyCode={request.verificationCode || request.refNumber}
              officeName={officeName}
              officeId={officeId}
              districtId={districtId}
              docType="leave_advice"
              docRef={request.refNumber}
              docTitle={`Leave Advice (${request.leaveType})`}
              subjectName={request.employeeName}
              approvedByName={request.reviewedBy || request.recommendedBy || 'Authorized Leave Officer'}
              approvedByDesignation="Authorized Leave Approving Officer"
              approvedAtIso={request.reviewedAt || request.createdAt}
              summaryNote={`${request.startDate} to ${request.endDate} (${request.workingDays} working days)`}
              lang={lang}
              compact
            />
          )}
        </div>
      </div>
    </div>
  );
};
