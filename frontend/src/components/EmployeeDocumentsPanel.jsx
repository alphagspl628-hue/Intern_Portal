import React, { useState } from 'react';
import DocumentTemplate, { docSlotKey, formatLongDate, printSinglePagePdf } from './DocumentTemplate';

export function getEmployeeIssuedDocs(documents, employeeId, employeeEmail) {
  const emailLower = String(employeeEmail || '').trim().toLowerCase();
  return (documents || []).filter((d) => {
    if (d.status !== 'Issued') return false;
    if (employeeId && d.recipientId === employeeId) return true;
    if (emailLower && String(d.recipientEmail || '').trim().toLowerCase() === emailLower) return true;
    return false;
  });
}

const DocumentCard = ({ title, icon, doc, emptyText, onPreview }) => (
  <section className="panel" style={{ marginBottom: 0 }}>
    <div className="mini-card-head" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="stat-icon material-symbols-outlined">{icon}</span>
        <div>
          <h3 style={{ marginBottom: 2 }}>{title}</h3>
          <div className="muted small">Gurudipak Salvi Pvt. Ltd. · Official PDF</div>
        </div>
      </div>
      {doc ? (
        <span className="status-pill" style={{ background: '#2f9e5b' }}>
          Assigned
        </span>
      ) : (
        <span className="status-pill" style={{ background: '#8a7f7e' }}>
          Not Assigned
        </span>
      )}
    </div>

    {doc ? (
      <div className="attendance-clock-card">
        <div className="muted small">
          <strong>Verification ID:</strong> <code>{doc.verificationCode}</code>
        </div>
        <div className="muted small">
          <strong>Issued Date:</strong> {formatLongDate(doc.issueDate || doc.issuedAt)}
        </div>
        <div className="muted small">
          <strong>Role:</strong> {doc.role}
        </div>
        {docSlotKey(doc.type) === 'offer' ? (
          <div className="muted small">
            <strong>Schedule:</strong> {doc.duration || '6 months'} · {doc.location || 'On-site Thane West'}
          </div>
        ) : (
          doc.workSummary && (
            <div className="muted small">
              <strong>Work Highlight:</strong> {doc.workSummary}
            </div>
          )
        )}
        <div className="row-actions" style={{ marginTop: 4 }}>
          <button type="button" className="btn-primary" onClick={() => onPreview(doc)}>
            <span className="material-symbols-outlined">picture_as_pdf</span>
            View &amp; Download PDF
          </button>
        </div>
      </div>
    ) : (
      <div className="doc-empty-box">
        <span className="doc-empty-msg">
          <span className="material-symbols-outlined">info</span>
          {emptyText}
        </span>
      </div>
    )}
  </section>
);

const EmployeeDocumentsPanel = ({ documents, employeeId, employeeEmail, employeeName }) => {
  const [previewDoc, setPreviewDoc] = useState(null);

  const issuedDocs = getEmployeeIssuedDocs(documents, employeeId, employeeEmail);
  const offerDoc = issuedDocs.find((d) => docSlotKey(d.type) === 'offer') || null;
  const certDoc = issuedDocs.find((d) => docSlotKey(d.type) === 'certificate') || null;

  return (
    <div>
      <div className="two-col-equal">
        <DocumentCard
          title="Internship Offer Letter"
          icon="description"
          doc={offerDoc}
          emptyText="Offer letter has not been assigned to you yet."
          onPreview={setPreviewDoc}
        />
        <DocumentCard
          title="Certificate of Appreciation"
          icon="workspace_premium"
          doc={certDoc}
          emptyText="Certificate of Appreciation has not been assigned to you yet."
          onPreview={setPreviewDoc}
        />
      </div>

      {previewDoc && (
        <div className="modal-overlay" onClick={() => setPreviewDoc(null)}>
          <div className="panel modal modal-pdf" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>
                {previewDoc.type} — {previewDoc.recipientName || employeeName}
              </h3>
              <button type="button" className="modal-close" onClick={() => setPreviewDoc(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="modal-body">
              <div className="pdf-preview-stage">
                <DocumentTemplate doc={previewDoc} />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-mini" onClick={() => printSinglePagePdf('.pdf-preview-stage .pdf-sheet')}>
                <span className="material-symbols-outlined">picture_as_pdf</span>
                Print / Save PDF
              </button>
              <button type="button" className="btn-mini approve" onClick={() => setPreviewDoc(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EmployeeDocumentsPanel;
