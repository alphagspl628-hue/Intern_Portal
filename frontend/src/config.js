// Base URL for the backend API.
// Port 5001 because macOS reserves 5000 for AirPlay Receiver.
const isLocal =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export const API =
  import.meta.env.VITE_API_URL ||
  (isLocal ? 'http://localhost:5001' : 'https://intern-portal-p3io.onrender.com');
