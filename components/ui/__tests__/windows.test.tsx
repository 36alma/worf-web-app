// @vitest-environment jsdom
import {cleanup, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it} from 'vitest';
import Modal from '../Modal';
import SideSheet from '../SideSheet';

afterEach(cleanup);

describe.each([
  ['Modal', Modal],
  ['SideSheet', SideSheet]
])('%s', (_name, Window) => {
  it('gives the focus to the window, not to its closing X: Enter would close it at once', () => {
    render(
      <Window open title="Jogosultságok" onClose={() => {}}>
        <button type="button">Első</button>
      </Window>
    );

    expect(document.activeElement).toBe(screen.getByRole('dialog'));
  });

  it('leaves the focus in a field that asks for it', () => {
    render(
      <Window open title="Új szerepkör" onClose={() => {}}>
        <input autoFocus aria-label="Név" />
      </Window>
    );

    expect(document.activeElement).toBe(screen.getByRole('textbox', {name: 'Név'}));
  });

  it('keeps the footer out of the part that scrolls, so nothing shows under its button', () => {
    render(
      <Window open title="Jogosultságok" onClose={() => {}} footer={<button type="button">Mentés</button>}>
        <p>Lista</p>
      </Window>
    );

    const scrolling = screen.getByText('Lista').closest('.overflow-y-auto');
    expect(scrolling).not.toBeNull();
    expect(scrolling?.contains(screen.getByRole('button', {name: 'Mentés'}))).toBe(false);
  });
});
