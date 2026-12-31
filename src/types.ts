export type FileType = 'PERSONAL' | 'INSTITUTIONAL' | 'SUBJECT';
export type FileStatus = 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
export type FilePriority = 'NORMAL' | 'URGENT';
export type HandoverStatus = 'PENDING' | 'COMPLETED' | 'REJECTED';

export interface OfficialFileRecord {
  id: string;
  fileNumber: string;
  fileName: string;
  subject: string;
  division: string;
  fileType: FileType;
  openDate: string;
  createdOfficer: string;
  currentCustodian: string;
  location: string;
  status: FileStatus;
  priority: FilePriority;
  remarks?: string;
  createdAt?: string;
}

export interface ArchiveRecord {
  id: string;
  fileId: string;
  fileNumber: string;
  fileName: string;
  division: string;
  officerName: string;
  archivedDate: string;
  boxNumber: string;
  rackNumber: string;
  shelfLocation: string;
  archiveReference: string;
  retentionPeriod: string;
  disposalDueDate: string;
  recordsOfficer: string;
  issuedTo?: string;
  issuedDate?: string;
  issueReason?: string;
  returnDueDate?: string;
  actualReturnDate?: string;
  isIssuedOut?: boolean;
}

export interface FileHandoverEntry {
  id: string;
  fileNumber: string;
  fileName: string;
  handingOverOfficer: string;
  takingOverOfficer: string;
  oldDivision: string;
  newDivision: string;
  transferDate: string;
  status: HandoverStatus;
  notes?: string;
  confirmedByHander?: boolean;
  confirmedByTaker?: boolean;
  approvedByAuthority?: boolean;
}

export interface FileMovementLog {
  id: string;
  fileNumber: string;
  action: string;
  actor: string;
  timestamp: string;
  details: string;
}
