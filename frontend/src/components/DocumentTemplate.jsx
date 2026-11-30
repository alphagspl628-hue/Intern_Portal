import React from 'react';

export function formatLongDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatShortIso(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toISOString().slice(0, 10);
}

export function isCertificateType(type) {
  return type === 'Certificate' || type === 'Certificate of Appreciation';
}

export function docSlotKey(type) {
  return isCertificateType(type) ? 'certificate' : 'offer';
}

export function upsertDocument(documents, newDoc) {
  const slot = docSlotKey(newDoc.type);
  const idx = documents.findIndex(
    (d) => d.recipientId === newDoc.recipientId && docSlotKey(d.type) === slot
  );
  if (idx === -1) return [newDoc, ...documents];
  return documents.map((d, i) => (i === idx ? { ...d, ...newDoc, _id: d._id } : d));
}

export function groupDocumentsByEmployee(approvedStaff, documents) {
  const rows = approvedStaff.map((emp) => {
    const empDocs = documents.filter((d) => d.recipientId === emp.internId);
    const offerDoc = empDocs.find((d) => docSlotKey(d.type) === 'offer') || null;
    const certDoc = empDocs.find((d) => docSlotKey(d.type) === 'certificate') || null;
    return { employee: emp, offerDoc, certDoc };
  });

  const knownIds = new Set(approvedStaff.map((e) => e.internId));
  const extraIds = Array.from(
    new Set(documents.map((d) => d.recipientId).filter((id) => id && !knownIds.has(id)))
  );
  extraIds.forEach((id) => {
    const empDocs = documents.filter((d) => d.recipientId === id);
    const sample = empDocs[0];
    rows.push({
      employee: {
        internId: id,
        name: sample.recipientName || id,
        email: sample.recipientEmail || '',
        phone: sample.recipientPhone || '',
        role: sample.role || '',
      },
      offerDoc: empDocs.find((d) => docSlotKey(d.type) === 'offer') || null,
      certDoc: empDocs.find((d) => docSlotKey(d.type) === 'certificate') || null,
    });
  });

  return rows;
}

/**
 * Isolates and prints the document sheet on exactly 1 single A4 page
 * without background dashboard DOM, avoiding unwanted duplicate pages.
 */
export function printSinglePagePdf(elementOrSelector) {
  let target = null;
  if (typeof elementOrSelector === 'string') {
    target = document.querySelector(elementOrSelector);
  } else if (elementOrSelector && elementOrSelector.nodeType === 1) {
    target = elementOrSelector;
  }
  if (!target) {
    target = document.querySelector('.pdf-sheet');
  }

  if (!target) {
    window.print();
    return;
  }

  const iframe = document.createElement('iframe');
  iframe.setAttribute(
    'style',
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;opacity:0;'
  );
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow.document;
  const styleTags = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((el) => el.outerHTML)
    .join('\n');

  iframeDoc.open();
  iframeDoc.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Document</title>
  ${styleTags}
  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }
    *, *::before, *::after {
      box-sizing: border-box;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      width: 210mm !important;
      height: 297mm !important;
      max-height: 297mm !important;
      overflow: hidden !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .pdf-sheet {
      width: 210mm !important;
      max-width: 210mm !important;
      height: 297mm !important;
      max-height: 297mm !important;
      min-height: 297mm !important;
      box-sizing: border-box !important;
      margin: 0 !important;
      padding: 12mm 18mm 14mm !important;
      border: none !important;
      box-shadow: none !important;
      background: #ffffff !important;
      overflow: hidden !important;
      page-break-before: avoid !important;
      page-break-after: avoid !important;
      page-break-inside: avoid !important;
      break-before: avoid !important;
      break-after: avoid !important;
      break-inside: avoid !important;
    }
  </style>
</head>
<body>
  ${target.outerHTML}
</body>
</html>`);
  iframeDoc.close();

  iframe.contentWindow.focus();
  setTimeout(() => {
    try {
      iframe.contentWindow.print();
    } catch {
      window.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    }
  }, 250);
}

const DocumentTemplate = ({ doc }) => {
  if (!doc) return null;

  const isCertificate = isCertificateType(doc.type);
  const isSigned = !!(doc.adminSigned || doc.status === 'Issued');
  const issueDate = formatLongDate(doc.issueDate || doc.issuedAt || new Date().toISOString().slice(0, 10));
  const startDate = formatLongDate(doc.startDate || new Date().toISOString().slice(0, 10));
  const endDate = formatLongDate(doc.endDate || '2026-12-01');
  const acceptByDate = formatShortIso(doc.acceptByDate || doc.startDate || new Date().toISOString().slice(0, 10));

  if (isCertificate) {
    const durationPhrase = doc.durationPhrase || 'just two months';

    return (
      <article className="pdf-sheet pdf-sheet--appreciation" aria-label="Certificate of Appreciation PDF">
        <header className="pdf-header-logo">
          <img src="/assets/makeindia-logo.png" alt="makeindia" className="pdf-logo-img" />
        </header>

        <p className="pdf-date-line">
          <strong>{issueDate}</strong>
        </p>

        <h2 className="pdf-subject-center">Subject: Certificate of Appreciation</h2>

        <p className="pdf-salutation">
          Dear <strong>{doc.recipientName}</strong>,
        </p>

        <div className="pdf-body">
          <p>
            I would like to take a moment to sincerely appreciate your dedication, hard work, and
            positive attitude during your time with us. In <strong>{durationPhrase}</strong>, you
            have shown remarkable commitment, responsibility, and a genuine willingness to learn and
            grow.
          </p>

          <p>
            Your consistency, attention to detail, and readiness to take on challenges have not gone
            unnoticed. You approach every task with sincerity and determination, and your efforts
            {(doc.role || doc.workSummary) && (
              <>
                {' '}
                as <strong>{doc.role || 'Intern'}</strong>
                {doc.workSummary && (
                  <>
                    {' '}
                    (<strong>{doc.workSummary}</strong>)
                  </>
                )}
              </>
            )}{' '}
            have made a meaningful impact on the team. It is rare to see someone contribute so much
            in such a short period of time, and you have truly set a high standard through your work
            ethic.
          </p>

          <p>
            Beyond your professional contributions, your presence has brought a sense of positivity
            and warmth. Your sincerity, respect for others, and emotional strength have made working
            with you a truly pleasant experience. You have proven that dedication combined with a
            good heart can make a lasting impression.
          </p>

          <p>
            As your time with us comes to an end, we want you to know that you will be remembered
            not just for the work you did, but for the person you are. Even though your journey here
            was short, the impact you leave behind is meaningful and lasting. Wherever life takes you
            next, may you continue to grow, shine, and achieve everything you dream of. You will
            always be appreciated and wished nothing but success and happiness.
          </p>
        </div>

        <footer className="pdf-appreciation-signoff">
          <p className="pdf-sincerely">Sincerely,</p>
          <div className="pdf-sig-stack">
            {isSigned ? (
              <img
                src="/assets/company-signature.png"
                alt="Authorized Signature"
                className="pdf-signature-img"
              />
            ) : (
              <div className="pdf-signature-placeholder">[Signature Pending]</div>
            )}
            <div className="pdf-company-block">
              <strong>Gurudipak Salvi Pvt. Ltd.</strong>
              <div>501, Vineeta CHS, Thane (West)</div>
              <div>9152359157</div>
            </div>
          </div>
        </footer>
      </article>
    );
  }

  return (
    <article className="pdf-sheet pdf-sheet--offer" aria-label="Offer Letter PDF">
      <header className="pdf-header-logo">
        <img
          src="/assets/makeindia-offer-header.png"
          alt="makeindia Offer Letter"
          className="pdf-offer-header-img"
        />
      </header>

      <div className="pdf-company-address">
        <strong>Gurudipak Salvi Pvt. Ltd.</strong>
        <div>Office No. 501, Vineeta C.H.S.,</div>
        <div>Gokhale Road,</div>
        <div>Thane (West), Thane, 400602</div>
        <div className="pdf-offer-date">
          <strong>{issueDate}</strong>
        </div>
      </div>

      <div className="pdf-offer-subject">
        <strong>Subject: Internship Offer Letter</strong>
        <div>
          <strong>Dear {doc.recipientName},</strong>
        </div>
      </div>

      <div className="pdf-body">
        <p>
          We are pleased to offer you{' '}
          <strong>{doc.internshipType || 'an unpaid internship'}</strong> at G.S. Private Limited.
          The duration of the internship will be <strong>{doc.duration || '6 months'}</strong>,
          starting from the date of your joining. We expect your full dedication, professionalism,
          and accountability toward the organization in all tasks, responsibilities, and actions you
          undertake as a representative of our company.
        </p>

        <p>We would also ask for your commitment and dedication.</p>

        <div className="pdf-section-block">
          <strong>Internship Details</strong>
          <div className="pdf-position-line">
            <strong>Position Title: {doc.role}</strong>
          </div>
          <ul className="pdf-details-list">
            <li>
              <strong>Start Date:</strong> <strong>{startDate}</strong>
            </li>
            <li>
              <strong>End Date:</strong> <strong>{endDate}</strong>
            </li>
            <li>
              <strong>Working Hours:</strong>{' '}
              <strong>{doc.workingHours || '10:00 AM - 6:00 PM'}</strong>
            </li>
            <li>
              <strong>Location:</strong> <strong>{doc.location || 'On-site Thane West'}</strong>
            </li>
            {doc.stipend && doc.stipend !== 'Unpaid Internship' && (
              <li>
                <strong>Stipend / Terms:</strong> <strong>{doc.stipend}</strong>
              </li>
            )}
          </ul>
        </div>

        <div className="pdf-section-block">
          <strong>Terms &amp; Conditions</strong>
          <p>
            As an intern, you are required to maintain confidentiality regarding any sensitive
            company information. This internship is offered on an at-will basis, and either party
            may terminate it at any time with prior notice.
          </p>
          <p>
            To accept this offer, please sign and return a copy of this letter by{' '}
            <strong>{acceptByDate}</strong>. We are excited to welcome you to the team and look
            forward to your contributions during this internship. Any types of leave taken by the
            Intern will be compensated as additional days, which can extend the original duration of
            the Internship.
          </p>
        </div>
      </div>

      <div className="pdf-offer-signoff">
        <p>Sincerely,</p>
        <div className="pdf-offer-sig-area">
          {isSigned ? (
            <img
              src="/assets/company-signature.png"
              alt="Authorized Signature"
              className="pdf-signature-img"
            />
          ) : (
            <span className="pdf-signature-placeholder">[Signature]</span>
          )}
        </div>
        <div className="pdf-offer-columns">
          <div>
            <strong>Gurudipak Salvi Pvt. Ltd.</strong>
            <div>501, Vineeta CHS, Thane (West)</div>
            <div>9152359157</div>
          </div>
          <div>
            <strong>{doc.recipientName}</strong>
            <div>
              <strong>{doc.role}</strong>
            </div>
            <div>
              <strong>{doc.recipientPhone || doc.recipientId}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="pdf-ack-block">
        <strong>Acknowledgment and Acceptance</strong>
        <p>
          I, <strong>{doc.recipientName}</strong>, accept the terms and conditions outlined in this
          offer letter.
        </p>
        <div className="pdf-ack-lines">
          <div>Signature: __________________________</div>
          <div>Date: __________________________</div>
        </div>
      </div>
    </article>
  );
};

export default DocumentTemplate;
