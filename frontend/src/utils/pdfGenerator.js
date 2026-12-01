import jsPDF from 'jspdf';
import autoTable, { applyPlugin } from 'jspdf-autotable';

try {
  applyPlugin(jsPDF);
} catch (e) {
  // Plugin registration handled gracefully
}

const COLORS = {
  primaryGreen: [21, 128, 61],
  darkSlate: [15, 23, 42],
  brandOrange: [234, 88, 12],
  amberGold: [217, 119, 6],
  borderGrey: [226, 232, 240],
  tableHeadBg: [30, 41, 59],
  tableAltBg: [248, 250, 252],
  textMuted: [100, 116, 139],
  accentTeal: [13, 148, 136],
};

const savePdfSafely = (doc, filename) => {
  try {
    doc.save(filename);
    return true;
  } catch (err) {
    console.warn('Standard doc.save failed, using Blob fallback:', err);
    try {
      const pdfBlob = doc.output('blob');
      const blobUrl = URL.createObjectURL(pdfBlob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.href = blobUrl;
      downloadAnchor.download = filename;
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      setTimeout(() => {
        document.body.removeChild(downloadAnchor);
        URL.revokeObjectURL(blobUrl);
      }, 1000);
      return true;
    } catch (fallbackErr) {
      console.error('All PDF download mechanisms failed:', fallbackErr);
      return false;
    }
  }
};

const drawOfficialHeader = (doc, title, subtitle, docNumber) => {
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(...COLORS.primaryGreen);
  doc.rect(0, 0, pageWidth, 5, 'F');
  doc.setFillColor(...COLORS.brandOrange);
  doc.rect(0, 5, pageWidth, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...COLORS.darkSlate);
  doc.text('GOVERNMENT OF PUNJAB', pageWidth / 2, 16, { align: 'center' });

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLORS.textMuted);
  doc.text('HOUSING URBAN DEVELOPMENT & PUBLIC HEALTH ENGINEERING DEPARTMENT (HUD&PHED)', pageWidth / 2, 21, { align: 'center' });

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...COLORS.brandOrange);
  doc.text('APNI CHHAT APNA GHAR (ACAG) PROGRAM', pageWidth / 2, 27, { align: 'center' });

  doc.setDrawColor(...COLORS.borderGrey);
  doc.setLineWidth(0.6);
  doc.line(14, 31, pageWidth - 14, 31);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...COLORS.darkSlate);
  doc.text(String(title || 'OFFICIAL REPORT').toUpperCase(), 14, 38);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLORS.textMuted);
  doc.text(String(subtitle || 'Real-Time Field Management & Audit Information System'), 14, 43);

  const refDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  doc.text(`Doc Ref: ${docNumber || 'ACAG-DPR'}`, pageWidth - 14, 38, { align: 'right' });
  doc.text(`Generated: ${refDate}`, pageWidth - 14, 43, { align: 'right' });
};

const drawOfficialFooter = (doc) => {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  const totalPages = doc.internal.getNumberOfPages();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.textMuted);
    doc.text(
      `Page ${i} of ${totalPages} • Apni Chhat Apna Ghar Program • Government of Punjab • Official Record`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );

    doc.setFillColor(...COLORS.primaryGreen);
    doc.rect(0, pageHeight - 3, pageWidth, 3, 'F');
  }
};

export const generateDprPdf = ({
  houses = [],
  engineers = [],
  visits = [],
  safetyIssues = [],
  date = new Date().toISOString().split('T')[0],
  scope = 'Punjab Province (All Divisions)',
  generatedBy = 'Administrator',
} = {}) => {
  try {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const docNo = `ACAG-DPR-${date.replace(/-/g, '')}`;
    drawOfficialHeader(doc, 'DAILY PROGRESS REPORT (DPR)', `Scope: ${scope} | Officer: ${generatedBy}`, docNo);

    let currentY = 48;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.darkSlate);
    doc.text('1. EXECUTIVE PROGRAM SNAPSHOT', 14, currentY);
    currentY += 3;

    const totalHouses = houses.length;
    const completedHouses = houses.filter((h) => h.status === 'Completed').length;
    const underConstruction = houses.filter((h) => h.status === 'Under Construction').length;
    const revisitHouses = houses.filter((h) => h.status === 'Re-Visit' || h.reInspectionRequired).length;
    const pendingVisits = visits.filter((v) => v.status === 'Scheduled').length;
    const activeEngineers = engineers.length;
    const openSafety = safetyIssues.filter((s) => s.status === 'Open').length;

    autoTable(doc, {
      startY: currentY,
      head: [['Total Houses', 'Under Const.', 'Re-Visits', 'Completed', 'Scheduled Visits', 'Engineers', 'Safety Hazards']],
      body: [[
        String(totalHouses),
        String(underConstruction),
        String(revisitHouses),
        String(completedHouses),
        String(pendingVisits),
        String(activeEngineers),
        String(openSafety),
      ]],
      theme: 'grid',
      headStyles: {
        fillColor: COLORS.tableHeadBg,
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
        halign: 'center',
      },
      bodyStyles: {
        fontSize: 8,
        fontStyle: 'bold',
        halign: 'center',
        textColor: COLORS.darkSlate,
      },
      styles: { cellPadding: 2 },
      margin: { left: 14, right: 14 },
    });

    currentY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : currentY + 20) + 7;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.darkSlate);
    doc.text('2. ENGINEER FIELD VISITS & QUALITY INSPECTION LOG', 14, currentY);
    currentY += 3;

    const visitsData = visits.length > 0
      ? visits.map((v) => [
          String(v.visitCode || v.id || ''),
          String(v.engineerName || 'Unassigned'),
          String(v.houseId || ''),
          String(v.division || ''),
          String(v.stage || 'Site Preparation'),
          String(v.visitDate || v.date || date),
          String(v.reInspectionRequired ? 'RE-VISIT' : v.status === 'Completed' ? 'COMPLETED' : (v.status || 'SCHEDULED')),
          String(v.purpose || 'Site inspection log'),
        ])
      : [['—', 'No engineer visits recorded in database yet', '—', '—', '—', '—', '—', '—']];

    autoTable(doc, {
      startY: currentY,
      head: [['Visit ID', 'Field Engineer', 'House ID', 'Division', 'Stage', 'Date', 'Status', 'Inspector Notes']],
      body: visitsData,
      theme: 'striped',
      headStyles: {
        fillColor: COLORS.primaryGreen,
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
      },
      bodyStyles: { fontSize: 7, textColor: COLORS.darkSlate },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 20 },
        1: { fontStyle: 'bold', cellWidth: 30 },
        2: { cellWidth: 20 },
        3: { cellWidth: 18 },
        4: { cellWidth: 20 },
        5: { cellWidth: 18 },
        6: { fontStyle: 'bold', cellWidth: 20 },
        7: { cellWidth: 'auto' },
      },
      styles: { cellPadding: 1.8 },
      margin: { left: 14, right: 14 },
    });

    currentY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : currentY + 30) + 7;
    if (currentY > 210) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.darkSlate);
    doc.text('3. REGISTERED HOUSES & MILESTONE PROGRESS', 14, currentY);
    currentY += 3;

    const houseRows = houses.length > 0
      ? houses.slice(0, 40).map((h) => [
          String(h.id || ''),
          String(h.ownerName || ''),
          String(h.district || ''),
          String(h.division || ''),
          String(h.projectTypeLabel || 'Vacant Plot'),
          String(h.stage || 'Site Preparation'),
          `${h.progressPct || 0}%`,
          String(h.status || 'Pending'),
        ])
      : [['—', 'No house records available in database yet', '—', '—', '—', '—', '0%', '—']];

    autoTable(doc, {
      startY: currentY,
      head: [['House ID', 'Owner Name', 'District', 'Division', 'Project Type', 'Current Stage', 'Progress', 'Status']],
      body: houseRows,
      theme: 'striped',
      headStyles: {
        fillColor: COLORS.brandOrange,
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
      },
      bodyStyles: { fontSize: 7, textColor: COLORS.darkSlate },
      styles: { cellPadding: 1.8 },
      margin: { left: 14, right: 14 },
    });

    currentY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : currentY + 30) + 7;
    if (currentY > 210) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.darkSlate);
    doc.text('4. SAFETY AUDITS & HAZARD MITIGATION LOG', 14, currentY);
    currentY += 3;

    const safetyData = safetyIssues.length > 0
      ? safetyIssues.map((s) => [
          String(s.id || ''),
          String(s.houseId || ''),
          String(s.issueType || ''),
          String(s.severity || 'Medium'),
          String(s.assignedEngineer || 'Unassigned'),
          String(s.status || 'Open'),
          String(s.reportedDate || date),
          String(s.description || ''),
        ])
      : [['—', 'No safety incidents recorded in database yet', '—', '—', '—', '—', '—', '—']];

    autoTable(doc, {
      startY: currentY,
      head: [['Incident ID', 'House ID', 'Issue Type', 'Severity', 'Supervising Engineer', 'Status', 'Reported Date', 'Description']],
      body: safetyData,
      theme: 'striped',
      headStyles: {
        fillColor: COLORS.tableHeadBg,
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
      },
      bodyStyles: { fontSize: 7, textColor: COLORS.darkSlate },
      styles: { cellPadding: 1.8 },
      margin: { left: 14, right: 14 },
    });

    currentY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : currentY + 30) + 8;

    if (currentY > 235) {
      doc.addPage();
      currentY = 25;
    }

    doc.setDrawColor(...COLORS.borderGrey);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, currentY, 182, 30, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.darkSlate);
    doc.text('OFFICIAL FIELD VERIFICATION & SIGN-OFF', 18, currentY + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Prepared By: __________________________', 18, currentY + 16);
    doc.text('Lead Field Inspector (PEC Verified)', 18, currentY + 22);

    doc.text('Verified By: __________________________', 78, currentY + 16);
    doc.text('Divisional Director HUD&PHED', 78, currentY + 22);

    doc.text('Official Stamp & Reference:', 140, currentY + 16);
    doc.text('[ ACAG-PUNJAB-MIS ]', 140, currentY + 22);

    drawOfficialFooter(doc);

    const filename = `ACAG_Daily_Progress_Report_${date}.pdf`;
    savePdfSafely(doc, filename);
    return filename;
  } catch (error) {
    console.error('generateDprPdf error:', error);
    alert('PDF Generation error: ' + error.message);
    return null;
  }
};

export const generateDomainPdf = ({
  domain = 'CONSTRUCTION',
  houses = [],
  safetyIssues = [],
  engineers = [],
  dateRange = 'Year-to-Date',
  districtFilter = 'All Districts',
} = {}) => {
  try {
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    const domainTitles = {
      CONSTRUCTION: 'HOUSING CONSTRUCTION & MILESTONE COMPLIANCE REPORT',
      SAFETY: 'SAFETY AUDIT, INCIDENTS & HAZARD MONITORING DOSSIER',
      ENGINEERS: 'PEC REGISTERED FIELD ENGINEERS SCORECARD & INSPECTION AUDIT',
    };

    const title = domainTitles[domain] || 'OFFICIAL ACAG PROGRESS REPORT';
    const subtitle = `Filter: ${districtFilter} | Timeframe: ${dateRange} | Program: Apni Chhat Apna Ghar`;
    const docNo = `ACAG-${domain}-${new Date().toISOString().split('T')[0].replace(/-/g, '')}`;

    drawOfficialHeader(doc, title, subtitle, docNo);

    let head = [];
    let body = [];
    let tableHeaderColor = COLORS.primaryGreen;

    if (domain === 'CONSTRUCTION') {
      tableHeaderColor = COLORS.primaryGreen;
      head = [['House ID', 'Owner Name', 'CNIC', 'District', 'Division', 'Project Type', 'Current Stage', 'Progress %', 'Status', 'Safety Alerts']];
      body = houses.length > 0
        ? houses.map((h) => [
            String(h.id || ''),
            String(h.ownerName || ''),
            String(h.ownerCnic || ''),
            String(h.district || ''),
            String(h.division || ''),
            String(h.projectTypeLabel || 'Vacant Plot'),
            String(h.stage || ''),
            `${h.progressPct || 0}%`,
            String(h.status || ''),
            (h.safetyIssuesCount || 0) > 0 ? `${h.safetyIssuesCount} Open` : 'Clear',
          ])
        : [['—', 'No house records available', '—', '—', '—', '—', '—', '0%', '—', '—']];
    } else if (domain === 'SAFETY') {
      tableHeaderColor = [190, 18, 60];
      head = [['Incident ID', 'House ID', 'Issue Type', 'Severity', 'Supervising Engineer', 'Status', 'Reported Date', 'Resolution Notes']];
      body = safetyIssues.length > 0
        ? safetyIssues.map((s) => [
            String(s.id || ''),
            String(s.houseId || ''),
            String(s.issueType || ''),
            String(s.severity || ''),
            String(s.assignedEngineer || 'Unassigned'),
            String(s.status || ''),
            String(s.reportedDate || ''),
            s.status === 'Resolved' ? (s.resolutionNotes || 'Closed') : 'Rectification Required',
          ])
        : [['—', 'No safety incidents recorded', '—', '—', '—', '—', '—', '—']];
    } else {
      tableHeaderColor = [79, 70, 229];
      head = [['Engineer Name', 'Reg No', 'Assigned Division', 'Assigned District', 'Assigned Houses', 'Completed Visits', 'Contact', 'Status']];
      body = engineers.length > 0
        ? engineers.map((e) => [
            String(e.name || ''),
            String(e.pecNo || ''),
            String(e.assignedDivision || ''),
            String(e.assignedDistrict || ''),
            String(e.assignedHousesCount || (e.assignedHouses ? e.assignedHouses.length : 0)),
            String(e.completedVisits || 0),
            String(e.phone || e.contact || ''),
            String(e.status || 'Active'),
          ])
        : [['—', 'No engineer records available', '—', '—', '0', '0', '—', '—']];
    }

    autoTable(doc, {
      startY: 48,
      head,
      body,
      theme: 'striped',
      headStyles: {
        fillColor: tableHeaderColor,
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
        halign: 'left',
      },
      bodyStyles: { fontSize: 7.5, textColor: COLORS.darkSlate },
      styles: { cellPadding: 2 },
      margin: { left: 14, right: 14 },
    });

    drawOfficialFooter(doc);

    const filename = `ACAG_${domain}_Report_${new Date().toISOString().split('T')[0]}.pdf`;
    savePdfSafely(doc, filename);
    return filename;
  } catch (error) {
    console.error('generateDomainPdf error:', error);
    alert('PDF Generation error: ' + error.message);
    return null;
  }
};

export const generateEngineerVisitCertificatePdf = (visit = {}) => {
  try {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const docNo = `ACAG-INSP-${visit.visitCode || visit.id || '001'}`;
    drawOfficialHeader(doc, 'OFFICIAL SITE INSPECTION CERTIFICATE', `Inspection Ref: ${visit.visitCode || visit.id || 'VST'} • Quality Audit Verification`, docNo);

    let currentY = 50;

    autoTable(doc, {
      startY: currentY,
      head: [['Inspection Attribute', 'Verified Field Data']],
      body: [
        ['Visit / Certificate ID', String(visit.visitCode || visit.id || '')],
        ['Field Engineer', `${visit.engineerName || 'Unassigned'} (PEC Verified)`],
        ['Site / House ID', String(visit.houseId || '')],
        ['Beneficiary Owner Name', String(visit.ownerName || '')],
        ['Division & District', `${visit.district || ''}, ${visit.division || 'Punjab'}`],
        ['Milestone Inspected', String(visit.stage || 'Site Preparation')],
        ['Inspection Date & Time', String(visit.visitDate || visit.date || new Date().toISOString().split('T')[0])],
        ['Compliance Status', visit.status === 'Completed' ? 'COMPLETED & VERIFIED' : String(visit.status || 'Scheduled')],
        ['Inspector Comments', String(visit.purpose || visit.notes || 'Inspection recorded.')],
      ],
      theme: 'grid',
      headStyles: {
        fillColor: COLORS.primaryGreen,
        textColor: [255, 255, 255],
        fontSize: 8.5,
        fontStyle: 'bold',
      },
      bodyStyles: { fontSize: 8, textColor: COLORS.darkSlate },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 55, fillColor: [248, 250, 252] },
        1: { cellWidth: 'auto' },
      },
      styles: { cellPadding: 3 },
      margin: { left: 14, right: 14 },
    });

    currentY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : currentY + 40) + 12;

    doc.setDrawColor(...COLORS.borderGrey);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, currentY, 182, 28, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.darkSlate);
    doc.text('ENGINEER VERIFICATION STAMP', 18, currentY + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Inspecting Engineer Signature: __________________', 18, currentY + 15);
    doc.text('Date of Seal: ' + new Date().toLocaleDateString('en-GB'), 18, currentY + 21);

    doc.text('Quality Control Directorate: [ VERIFIED ]', 110, currentY + 15);
    doc.text('Apni Chhat Apna Ghar Program', 110, currentY + 21);

    drawOfficialFooter(doc);

    const filename = `ACAG_Inspection_Certificate_${visit.visitCode || visit.id || 'Visit'}.pdf`;
    savePdfSafely(doc, filename);
    return filename;
  } catch (error) {
    console.error('generateEngineerVisitCertificatePdf error:', error);
    alert('Certificate generation error: ' + error.message);
    return null;
  }
};
