import React from 'react';
import { Link } from 'react-router-dom';

const Footer = ({ roleLabel }) => {
  return (
    <footer className="portal-footer">
      <div className="portal-footer-left">
        <span className="footer-brand-pill">GSPL</span>
        <span>© {new Date().getFullYear()} GSPL Internal &amp; Attendance Portal</span>
        {roleLabel && <span className="footer-dot">·</span>}
        {roleLabel && <span>Workspace: {roleLabel}</span>}
      </div>
      <div className="portal-footer-right">
        <span className="system-pill">
          <span className="system-dot" />
          All Systems Operational
        </span>
        <Link to="/login" className="footer-link">Switch Account</Link>
        <a href="mailto:alphagspl628@gmail.com" className="footer-link">IT &amp; HR Support</a>
      </div>
    </footer>
  );
};

export default Footer;
