// @vitest-environment jsdom
import type {Editor} from '@tiptap/core';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, beforeAll, expect, it, vi} from 'vitest';
import hu from '@/messages/hu.json';
import MarkdownEditor from '../MarkdownEditor';
import {buildPostEditorI18n} from '../postEditorI18n';

const label = (key: string) => key.split('.').reduce<unknown>((value, part) => (value as Record<string, unknown>)[part], hu.editor) as string;
const post = '<h2>Munkarend</h2><p>Zárva tartunk.</p><table><tbody><tr><td><p>Ügyelet</p></td></tr></tbody></table>';

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(cleanup);

const open = async () => {
  render(<MarkdownEditor value={post} onChange={() => {}} i18n={buildPostEditorI18n(label)} />);
  const text = await screen.findByText('Zárva tartunk.');
  const {editor} = text.closest('.tiptap-editor') as HTMLElement & {editor: Editor};
  /** Puts the caret at the start of a text, as a click or a tap does. */
  const caretTo = (words: string) =>
    act(async () => {
      editor.commands.setTextSelection(editor.view.posAtDOM(screen.getByText(words), 0));
    });
  return {caretTo};
};
const pressed = () => screen.getAllByRole('button').filter((button) => button.dataset.active === 'true').map((button) => button.getAttribute('aria-label'));
const tableTools = () => screen.queryByRole('button', {name: hu.editor.table.deleteTable});

it('shows what is under the caret, also when only the caret has moved', async () => {
  const {caretTo} = await open();

  await caretTo('Munkarend');
  expect(pressed()).toEqual([hu.editor.toolbar.heading2]);
  expect(tableTools()).toBeNull();

  await caretTo('Ügyelet');
  expect(pressed()).toEqual([hu.editor.toolbar.paragraph, hu.editor.toolbar.table]);
  expect(tableTools()).not.toBeNull();

  await caretTo('Zárva tartunk.');
  expect(pressed()).toEqual([hu.editor.toolbar.paragraph]);
  expect(tableTools()).toBeNull();
});

it("opens the table's menu in a table only: elsewhere it would be empty and hide the browser's own", async () => {
  const {caretTo} = await open();

  await caretTo('Zárva tartunk.');
  // `fireEvent` answers false when the browser's menu was held back.
  expect(fireEvent.contextMenu(screen.getByText('Zárva tartunk.'))).toBe(true);
  expect(screen.queryByRole('menu')).toBeNull();

  await caretTo('Ügyelet');
  expect(fireEvent.contextMenu(screen.getByText('Ügyelet'))).toBe(false);
  expect(screen.getByRole('menuitem', {name: hu.editor.table.deleteTable})).not.toBeNull();
});
