/** Render tests: the checkboxes are there only while something is selected, and narrow windows lose no detail. */
import type {ComponentType} from 'react';
import {NextIntlClientProvider} from 'next-intl';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';
import {formatUploadedAt} from '@/lib/utils/formatFiles';
import messages from '@/messages/hu.json';
import type {EntryListProps, FsEntry} from '../entryTypes';
import FileGrid from '../FileGrid';
import FileTable from '../FileTable';

vi.mock('@/lib/api/files', () => ({}));

const entries: FsEntry[] = [
  {kind: 'folder', id: 'd1', name: 'Szerződések', scope: 'private', created_at: '2026-01-01T00:00:00Z', is_owner: true, can_share: true, is_starred: false},
  {
    kind: 'file',
    id: 'f1',
    original_name: 'jegyzet.pdf',
    mime_type: 'application/pdf',
    size_bytes: 1024,
    scope: 'private',
    uploaded_at: '2026-01-02T00:00:00Z',
    is_owner: true,
    can_share: true,
    folder_id: null,
    is_starred: false
  }
];

const render = (List: ComponentType<EntryListProps>, props: Partial<EntryListProps>) => {
  const noop = () => undefined;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="hu" messages={messages} timeZone="Europe/Budapest">
      <List
        entries={entries}
        selectedIds={new Set()}
        onToggleSelect={noop}
        onOpenFile={noop}
        onOpenFolder={noop}
        onToggleStar={noop}
        getActionItems={() => []}
        {...props}
      />
    </NextIntlClientProvider>
  );
};

describe.each([
  ['FileGrid', FileGrid],
  ['FileTable', FileTable]
])('%s', (_, List) => {
  const checkboxes = (props: Partial<EntryListProps>) => render(List, props).match(/<input type="checkbox"[^>]*>/g) ?? [];

  it('has no checkboxes while nothing is selected', () => {
    expect(checkboxes({})).toEqual([]);
  });

  it('has one for each entry while something is selected', () => {
    const shown = checkboxes({selectedIds: new Set(['f1'])});
    expect(shown.map((input) => input.match(/aria-label="([^"]*)"/)?.[1])).toEqual(['Kijelölés: Szerződések', 'Kijelölés: jegyzet.pdf']);
    expect(shown.map((input) => input.includes('checked=""'))).toEqual([false, true]);
  });

  it('never has any in a list without selection', () => {
    expect(checkboxes({selectable: false, selectedIds: new Set(['f1'])})).toEqual([]);
  });
});

describe('the name column of FileTable', () => {
  /** The separate texts of the first cell in the row of an entry. */
  const nameCell = (id: string, props: Partial<EntryListProps> = {}) => {
    const row = render(FileTable, props).split('<tr').find((part) => part.includes(`data-entry-id="${id}"`)) ?? '';
    return row.split('<td')[1].replace(/^[^>]*>/, '').split(/<[^>]*>/).filter(Boolean);
  };

  it('has under the name what the columns hidden in narrow windows say', () => {
    expect(nameCell('d1')).toEqual(['Szerződések', 'Mappa', formatUploadedAt('2026-01-01T00:00:00Z')]);
    expect(nameCell('f1')).toEqual(['jegyzet.pdf', 'PDF · 1.0 KB', formatUploadedAt('2026-01-02T00:00:00Z')]);
  });

  it('names the groups of a file there as well', () => {
    const groupsByFileId = {f1: ['Marketing', 'Nyomda']};
    expect(nameCell('f1', {groupsByFileId}).slice(-2)).toEqual(['Csoportok:', 'Marketing, Nyomda']);
    expect(nameCell('d1', {groupsByFileId})).toHaveLength(3);
  });
});
