import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { callApi } from '../api';

export default function ReportsPage({ token, role, settings, notify, onSettingsSaved }) {
  const isAdmin = role === 'ADMIN';
  const todayStr = new Date().toISOString().slice(0, 10);
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [opts, setOpts] = useState({
    viewerCanSeeStudentNames: settings?.viewerCanSeeStudentNames !== 'false',
    viewerCanSeeWhatsapp: settings?.viewerCanSeeWhatsapp === 'true',
    allowManualQrFallback: settings?.allowManualQrFallback !== 'false'
  });

  const loadReport = (f = fromDate, t = toDate) => {
    setLoading(true);
    callApi('apiGetAttendanceReport', token, { fromDate: f, toDate: t })
      .then((r) => { setRows(r.rows); setLoaded(true); })
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoading(false));
  };

  const exportCsv = () => {
    if (rows.length === 0) { notify('Load a report first.', 'info'); return; }
    const lines = ['Date,Roll Number,Student Name,Status,Method,Timestamp'].concat(rows.map((r) =>
      [r.date, r.rollNumber, r.studentName, r.status, r.source, r.timestamp].map((v) => {
        let s = String(v || '');
        if (/^[=+\-@]/.test(s)) s = `'${s}`;
        return `"${s.replace(/"/g, '""')}"`;
      }).join(',')
    ));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `attendance-report-${fromDate || 'all'}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    if (rows.length === 0) { notify('Load a report first.', 'info'); return; }
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const rangeLabel = fromDate || toDate ? `${fromDate || 'Start'} to ${toDate || 'Today'}` : 'All Recorded Dates';
    doc.setFontSize(16);
    doc.setTextColor(15, 23, 42);
    doc.text('Student Activity Portal — Attendance Report', 40, 44);
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`Date Range: ${rangeLabel}   |   Total Records: ${rows.length}`, 40, 62);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 76);

    autoTable(doc, {
      startY: 92,
      head: [['#', 'Date', 'Roll No', 'Student Name', 'Status', 'Method', 'Time']],
      body: rows.map((r, idx) => [
        idx + 1,
        r.date,
        r.rollNumber,
        r.studentName,
        r.status,
        r.source,
        r.timestamp ? new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
      ]),
      styles: { fontSize: 9, cellPadding: 5 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [241, 245, 249] }
    });
    const fileTag = fromDate && fromDate === toDate ? fromDate : new Date().toISOString().slice(0, 10);
    doc.save(`attendance-report-${fileTag}.pdf`);
  };

  const saveSettings = () => {
    callApi('apiUpdateSettings', token, opts)
      .then(() => { notify('Settings saved.', 'success'); onSettingsSaved(); })
      .catch((e) => notify(e.message, 'error'));
  };

  return (
    <>
      <div className="card">
        <div className="flex-between" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Daily Attendance Report (PDF & CSV)</h3>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => { setFromDate(''); setToDate(''); loadReport('', ''); }}>
            Show All Dates
          </button>
        </div>
        <div className="form-grid">
          <div className="field"><label>From Date</label><input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></div>
          <div className="field"><label>To Date</label><input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></div>
          <div className="flex-gap" style={{ alignItems: 'flex-end', marginBottom: 11 }}>
            <button type="button" className="btn btn-primary" disabled={loading} onClick={() => loadReport()}>{loading ? 'Loading...' : 'Load Report'}</button>
            <button type="button" className="btn btn-success" onClick={exportPdf}>Download PDF</button>
            <button type="button" className="btn btn-soft" onClick={exportCsv}>Export CSV</button>
          </div>
        </div>
        {!loaded ? <p className="muted">Select a date (default: Today) and click Load Report to download PDF or CSV.</p> : rows.length === 0 ? <p className="muted">No records in selected date range.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Roll No</th><th>Student</th><th>Status</th><th>Method</th></tr></thead>
              <tbody>
                {rows.map((x, i) => (
                  <tr key={i}>
                    <td>{x.date}</td>
                    <td className="mono">{x.rollNumber}</td>
                    <td>{x.studentName}</td>
                    <td>{x.status}</td>
                    <td>{x.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isAdmin && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Privacy & Portal Settings</h3>
          <div className="field"><label><input type="checkbox" checked={opts.viewerCanSeeStudentNames} onChange={(e) => setOpts({ ...opts, viewerCanSeeStudentNames: e.target.checked })} /> Allow Viewers to see student full names</label></div>
          <div className="field"><label><input type="checkbox" checked={opts.viewerCanSeeWhatsapp} onChange={(e) => setOpts({ ...opts, viewerCanSeeWhatsapp: e.target.checked })} /> Allow Viewers to see student WhatsApp numbers</label></div>
          <div className="field"><label><input type="checkbox" checked={opts.allowManualQrFallback} onChange={(e) => setOpts({ ...opts, allowManualQrFallback: e.target.checked })} /> Allow 4-digit manual attendance entry</label></div>
          <button type="button" className="btn btn-primary" onClick={saveSettings}>Save Settings</button>
        </div>
      )}
    </>
  );
}