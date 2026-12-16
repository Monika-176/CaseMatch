import React, { useState } from 'react';

const paths = {
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  moon: 'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
  bell: 'M18 8a6 6 0 0 0-12 0c0 6-2 7-3 9h18c-1-2-3-3-3-9ZM10 20a2 2 0 0 0 4 0',
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  file: 'M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8m-8 4h5',
  folder: 'M3 6h7l2 2h9v12H3z',
  inbox: 'M3 14l3-10h12l3 10v6H3z M3 14h5l2 3h4l2-3h5',
  court: 'M2 8l10-6 10 6H2z M5 11v7m5-7v7m4-7v7m5-7v7 M3 21h18',
  calendar: 'M3 5h18v16H3z M7 2v6m10-6v6M3 10h18',
  logout: 'M10 3H4v18h6m-1-9h12m-5-5 5 5-5 5',
  scales: 'M12 3v17m-5 1h10M3 7l18-2M6 7l-4 8h8L6 7Zm12-2-4 8h8l-4-8Z',
  book: 'M3 4h5q4 0 4 3 0-3 4-3h5v15h-5q-4 0-4 2 0-2-4-2H3z M12 7v14',
};
export function Icon({name, size = 20}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
export default function ThemeToggle() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  function toggle() {
    const theme = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#F7F9FC' : '#0A0E1A');
    try { localStorage.setItem('cm_theme', theme); } catch {}
    setDark(!dark);
  }
  return <button type="button" className="icon-button" aria-label="Dark mode" aria-pressed={dark} title={dark ? 'Use light mode' : 'Use dark mode'} onClick={toggle}><Icon name={dark ? 'sun' : 'moon'} /></button>;
}
