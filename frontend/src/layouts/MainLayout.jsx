import React from 'react';
import { Navbar } from '../components/navigation/Navbar';

export function MainLayout({ children, activePanel, onOpenPanel }) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar activePanel={activePanel} onOpenPanel={onOpenPanel} />
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  );
}
