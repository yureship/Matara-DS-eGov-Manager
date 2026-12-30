/**
 * Matara Divisional Secretariat - Social Services Division
 * Google Apps Script Serverless Backend (Supports 66 GN Division Sheet Tabs)
 *
 * Deploy as Web App:
 * 1. Open your existing Google Sheet -> Extensions -> Apps Script
 * 2. Paste this file into Code.gs
 * 3. Project Settings -> Script Properties -> Add API_SECRET = <strong random secret>
 * 4. Deploy -> New deployment (or Manage deployments -> Edit -> New version) -> Web app (Execute as: Me, Who has access: Anyone)
 */
const RESERVED_TABS = ['WelfareActivities', 'DivisionPrograms', 'VoluntaryOrgs'];
const SHEET_HEADERS_12 = [
  'අනු අංකය',
  'ලේඛන අංකය',
  'නම',
  'භාරකරුගේ නම',
  'ලිපිනය',
  'ආබාධිත භාවය',
  'දුරකථන අංකය',
  'ජා.හැ.අංකය',
  'උපන් දිනය',
  'ස්ත්‍රී පුරුෂ භාවය',
  'QR අංකය',
  'පුණරුත්තාපන සැලසුම්',
];

function getSecretToken_() {
  return PropertiesService.getScriptProperties().getProperty('API_SECRET') || '';
}

function authorize_(token) {
  const expected = getSecretToken_();
  return Boolean(expected) && token === expected;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function listGnTabs_(ss) {
  return ss
    .getSheets()
    .filter(function (s) {
      return RESERVED_TABS.indexOf(s.getName()) === -1;
    })
    .map(function (s) {
      return {
        title: s.getName(),
        rowCount: Math.max(0, s.getLastRow() - 1),
      };
    });
}

function readSingleTab_(sheet) {
  if (!sheet || sheet.getLastRow() === 0) {
    return { headers: SHEET_HEADERS_12, rows: [] };
  }
  const values = sheet.getDataRange().getDisplayValues();
  const headers = values.length > 0 ? values[0] : SHEET_HEADERS_12;
  const rows = values.length > 1 ? values.slice(1) : [];
  return { headers: headers, rows: rows };
}

function appendUniqueRowsToTab_(sheet, incomingRows) {
  if (!sheet || !incomingRows || incomingRows.length === 0) return 0;
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(SHEET_HEADERS_12);
  }
  const existing = sheet.getDataRange().getDisplayValues();
  const seen = {};
  for (var i = 1; i < existing.length; i++) {
    var r = existing[i];
    var ser = String(r[0] || '').trim().toLowerCase();
    var fileNo = String(r[1] || '').trim().toLowerCase();
    var name = String(r[2] || '').trim().toLowerCase();
    var nic = String(r[7] || '').trim().toUpperCase();
    if (nic) seen['nic|' + nic] = true;
    if (fileNo && name) seen['file|' + fileNo + '|' + name] = true;
    if (ser && name) seen['ser|' + ser + '|' + name] = true;
  }

  var toAppend = [];
  for (var j = 0; j < incomingRows.length; j++) {
    var row = incomingRows[j];
    var rSer = String(row[0] || '').trim().toLowerCase();
    var rFile = String(row[1] || '').trim().toLowerCase();
    var rName = String(row[2] || '').trim().toLowerCase();
    var rNic = String(row[7] || '').trim().toUpperCase();
    if (rNic && seen['nic|' + rNic]) continue;
    if (rFile && rName && seen['file|' + rFile + '|' + rName]) continue;
    if (rSer && rName && seen['ser|' + rSer + '|' + rName]) continue;
    if (rNic) seen['nic|' + rNic] = true;
    if (rFile && rName) seen['file|' + rFile + '|' + rName] = true;
    if (rSer && rName) seen['ser|' + rSer + '|' + rName] = true;
    toAppend.push(row);
  }

  if (toAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, 12).setValues(toAppend);
  }
  return toAppend.length;
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const token = params.token || '';
  if (!authorize_(token)) {
    return jsonOut_({ ok: false, error: 'Unauthorized' });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const action = params.action || 'list';
  const tabs = listGnTabs_(ss);

  if (action === 'tabs') {
    return jsonOut_({
      ok: true,
      spreadsheetTitle: ss.getName(),
      tabs: tabs,
    });
  }

  if (action === 'listAll') {
    const tabBatches = [];
    const sheets = ss.getSheets();
    for (var i = 0; i < sheets.length; i++) {
      var sh = sheets[i];
      if (RESERVED_TABS.indexOf(sh.getName()) !== -1) continue;
      var parsed = readSingleTab_(sh);
      if (parsed.rows.length > 0) {
        tabBatches.push({
          tabName: sh.getName(),
          headers: parsed.headers,
          rows: parsed.rows,
        });
      }
    }
    return jsonOut_({
      ok: true,
      spreadsheetTitle: ss.getName(),
      tabs: tabs,
      tabBatches: tabBatches,
    });
  }

  const requestedTab = params.tab || '';
  const targetSheet =
    (requestedTab ? ss.getSheetByName(requestedTab) : null) ||
    ss.getSheetByName('SocialServices') ||
    ss.getSheets()[0];
  const single = readSingleTab_(targetSheet);

  return jsonOut_({
    ok: true,
    spreadsheetTitle: ss.getName(),
    sheetName: targetSheet ? targetSheet.getName() : '',
    tabs: tabs,
    headers: single.headers,
    rows: single.rows,
  });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!authorize_(body.token)) {
      return jsonOut_({ ok: false, error: 'Unauthorized' });
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Route each beneficiary strictly to its matching GN Division tab without overwriting existing data
    if (body.action === 'syncByGnTab' && Array.isArray(body.records)) {
      const sheetByNormName = {};
      ss.getSheets().forEach(function (sh) {
        sheetByNormName[sh.getName().trim().toLowerCase()] = sh;
      });

      const grouped = {};
      for (var i = 0; i < body.records.length; i++) {
        var rec = body.records[i];
        var key = String((rec && rec.gnDivision) || '').trim().toLowerCase();
        if (!key || !sheetByNormName[key]) continue;
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(rec.row);
      }

      var totalAdded = 0;
      var tabsUpdated = 0;
      Object.keys(grouped).forEach(function (k) {
        var added = appendUniqueRowsToTab_(sheetByNormName[k], grouped[k]);
        if (added > 0) {
          totalAdded += added;
          tabsUpdated++;
        }
      });
      return jsonOut_({ ok: true, count: totalAdded, tabsUpdated: tabsUpdated });
    }

    if (body.action === 'syncBeneficiaries' && Array.isArray(body.rows)) {
      const targetTab = body.tabName || '';
      const sheet =
        (targetTab ? ss.getSheetByName(targetTab) : null) ||
        ss.getSheetByName('SocialServices') ||
        ss.getSheets()[0];
      const added = appendUniqueRowsToTab_(sheet, body.rows);
      return jsonOut_({ ok: true, count: added, sheetName: sheet.getName() });
    }

    if (body.action === 'uploadPostScan') {
      const dataUrl = String(body.dataUrl || body.fileBase64 || '');
      const base64Match = dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/i);
      const resolvedMime = String(body.mimeType || (base64Match ? base64Match[1] : 'application/pdf'));
      const rawB64 = base64Match ? base64Match[2] : dataUrl;
      if (!rawB64) {
        return jsonOut_({ ok: false, error: 'Missing file base64 content.' });
      }
      const cleanName = String(body.fileName || 'scanned_letter.pdf').replace(/[\\/:*?"<>|]+/g, '_');
      const yr = String(body.year || new Date().getFullYear());
      const directionLabel = String(body.direction || 'inward') === 'outward' ? 'Outward' : 'Inward';
      const inwardRef = String(body.inwardNo || 'MAIL').replace(/[\\/:*?"<>|]+/g, '_');

      const rootName = 'Matara_DS_Post_Mail_Scans';
      const rootIt = DriveApp.getFoldersByName(rootName);
      const rootFolder = rootIt.hasNext() ? rootIt.next() : DriveApp.createFolder(rootName);
      const yrIt = rootFolder.getFoldersByName(yr);
      const yrFolder = yrIt.hasNext() ? yrIt.next() : rootFolder.createFolder(yr);
      const dirIt = yrFolder.getFoldersByName(directionLabel);
      const targetFolder = dirIt.hasNext() ? dirIt.next() : yrFolder.createFolder(directionLabel);

      const bytes = Utilities.base64Decode(rawB64);
      const blob = Utilities.newBlob(bytes, resolvedMime, inwardRef + '_' + cleanName);
      const driveFile = targetFolder.createFile(blob);
      try {
        driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {
        // Organizational workspace policies may keep domain-only sharing; URL still works for staff
      }
      const fileId = driveFile.getId();
      return jsonOut_({
        ok: true,
        fileId: fileId,
        fileUrl: driveFile.getUrl(),
        previewUrl: 'https://drive.google.com/file/d/' + fileId + '/preview',
        downloadUrl: 'https://drive.google.com/uc?export=download&id=' + fileId,
        fileName: driveFile.getName(),
        mimeType: resolvedMime,
        storageProvider: 'Google Drive (Apps Script)',
      });
    }

    return jsonOut_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}
