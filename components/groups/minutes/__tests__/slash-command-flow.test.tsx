// @vitest-environment jsdom
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

const {remove} = vi.hoisted(() => ({remove: vi.fn().mockResolvedValue(undefined)}));

vi.mock('next-intl', () => ({useTranslations: () => (key: string) => key}));
vi.mock('../editor/EntityModalProvider', () => ({useEntityModals: () => ({create: vi.fn(), modify: vi.fn(), view: vi.fn()})}));
vi.mock('../editor/entities', () => ({
  ENTITY_ADAPTERS: {
    task: {list: async () => ({items: [{type: 'task', id: 't1', label: 'Régi feladat', isOwner: true}], hasMore: false}), remove}
  }
}));

import SlashCommandFlow, {type SlashCommandFlowProps} from '../editor/SlashCommandFlow';

afterEach(cleanup);

const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByText(name));
  });
};

describe('SlashCommandFlow', () => {
  it('removes the command text only once when a deletion is confirmed', async () => {
    const deleteRange = vi.fn();
    const chain = {focus: () => chain, deleteRange: (range: unknown) => (deleteRange(range), chain), run: () => true};
    const range = {from: 1, to: 7};
    const props = {
      ctx: {groupId: 'g1', locale: 'hu'},
      commands: [{name: 'task', title: 'Feladat', description: '', actions: [{action: 'delete', title: 'Törlés'}]}],
      trigger: {editor: {isDestroyed: false, chain: () => chain}, command: 'task', range, rect: {left: 0, bottom: 0}},
      onFinished: vi.fn(),
      onForbidden: vi.fn()
    } as unknown as SlashCommandFlowProps;

    await act(async () => {
      render(<SlashCommandFlow {...props} />);
    });
    await click('Törlés');
    await click('Régi feladat');
    await click('editor.flow.yes_delete');

    expect(remove).toHaveBeenCalledTimes(1);
    // A second removal would eat the text that has moved into the command's place.
    expect(deleteRange.mock.calls).toEqual([[range]]);
  });
});
