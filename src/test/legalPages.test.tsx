import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ResponsibilityGate from '@/components/ResponsibilityGate';
import Privacy from '@/pages/Privacy';
import Imprint from '@/pages/Imprint';

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); window.location.hash = '#/?course=X'; });

describe('AD7 — legal text is readable before accepting', () => {
  it.each([['Datenschutz', /Datenschutzerklärung PubGolf/], ['Impressum', /Impressum/]])('%s', (name, body) => {
    render(<ResponsibilityGate><p>app</p></ResponsibilityGate>);
    fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.getByTestId('legal-text').textContent).toMatch(body);
    expect(window.location.hash).toBe('#/?course=X');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Tour planen' })).toBeInTheDocument();
  });
});

describe('AD12 — Back works on a directly opened legal page', () => {
  it.each(['/privacy', '/imprint'])('%s', path => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<p>home</p>} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/imprint" element={<Imprint />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('home')).toBeInTheDocument();
  });
});
