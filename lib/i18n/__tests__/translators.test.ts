import {createTranslator} from 'next-intl';
import {describe, expect, it} from 'vitest';
import en from '@/messages/en.json';
import hu from '@/messages/hu.json';
import {getErrorMessages, resolveErrorLocale} from '../errorMessages';
import {translateFileApiError, type FilesTranslations} from '../files';
import {translateFolderApiError, type FoldersTranslations} from '../folders';
import {
  translateInboxActionStatus,
  translateNotificationApiError,
  translateNotificationCategory,
  type NotificationsTranslations
} from '../notifications';
import {translateSearchApiError, type SearchTranslations} from '../search';
import {translateTaskEvent, translateTaskValue} from '../taskHistory';
import {translateTaskApiError, translateTaskPriority, translateTaskStatus, translateTaskType, type TaskTranslations} from '../tasks';

// The real texts, so a key that is renamed in messages/ fails here.
const translator = <T>(namespace: string) => createTranslator({locale: 'hu', messages: hu, namespace: namespace as 'tasks'}) as unknown as T;
const failure = (status: number, detail?: string) => ({response: {status, data: {detail}}});

describe('error messages of the error pages', () => {
  it('are Hungarian for every language but English', () => {
    expect(getErrorMessages('en')).toBe(en.errors);
    expect(getErrorMessages('de')).toBe(hu.errors);
    expect(getErrorMessages(undefined)).toBe(hu.errors);
    expect([resolveErrorLocale('en'), resolveErrorLocale(null)]).toEqual(['en', 'hu']);
  });
});

describe('task texts', () => {
  const t = translator<TaskTranslations>('tasks');

  it('translates what it knows and shows the rest as it came', () => {
    expect(translateTaskStatus(t, 'IN_PROGRESS')).toBe(hu.tasks.status_enum.IN_PROGRESS);
    expect(translateTaskStatus(t, 'FROZEN')).toBe('FROZEN');
    expect(translateTaskType(t, 'BUG')).toBe(hu.tasks.types.BUG);
    expect(translateTaskType(t, 'WISH')).toBe('WISH');
  });

  it.each(['urgent', 'CRITICAL', 'HIGHEST'])('calls the priority %s the highest one', (priority) => {
    expect(translateTaskPriority(t, priority)).toBe(hu.tasks.priority_enum.HIGHEST);
  });
  it('shows an unknown priority as it came', () => {
    expect(translateTaskPriority(t, 'whenever')).toBe('whenever');
  });

  it('explains a failure by its status, or else with the given text', () => {
    const fallback = 'errors.default';
    expect(translateTaskApiError(t, failure(403), fallback)).toBe(hu.tasks.errors.api['403']);
    expect(translateTaskApiError(t, failure(418), fallback)).toBe(t(fallback));
    expect(translateTaskApiError(t, new Error('offline'), fallback)).toBe(t(fallback));
  });
});

describe('notification texts', () => {
  const t = translator<NotificationsTranslations>('notifications');

  it('translates what it knows and shows the rest as it came', () => {
    const [category] = Object.keys(hu.notifications.category_enum) as (keyof typeof hu.notifications.category_enum)[];
    expect(translateNotificationCategory(t, category)).toBe(hu.notifications.category_enum[category]);
    expect(translateNotificationCategory(t, 'NEW')).toBe('NEW');
    const [status] = Object.keys(hu.notifications.action_status_enum) as (keyof typeof hu.notifications.action_status_enum)[];
    expect(translateInboxActionStatus(t, status)).toBe(hu.notifications.action_status_enum[status]);
    expect(translateInboxActionStatus(t, 'NEW')).toBe('NEW');
  });

  it('explains a failure by its status, or else with the given text', () => {
    const [status] = Object.keys(hu.notifications.errors.api) as (keyof typeof hu.notifications.errors.api)[];
    const fallback = 'title' as Parameters<NotificationsTranslations>[0];
    expect(translateNotificationApiError(t, failure(Number(status)), fallback)).toBe(hu.notifications.errors.api[status]);
    expect(translateNotificationApiError(t, undefined, fallback)).toBe(t(fallback));
  });
});

describe('file, folder and search errors', () => {
  it('uses the texts of their own page', () => {
    const files = translator<FilesTranslations>('files');
    const folders = translator<FoldersTranslations>('folders');
    const search = translator<SearchTranslations>('search');
    expect(translateFileApiError(files, failure(409, 'Van már ilyen'), 'errors.default' as never)).toBe('Van már ilyen');
    expect(translateFileApiError(files, new Error('x'), 'errors.default' as never)).toBe(files('errors.default' as never));
    expect(translateFolderApiError(folders, new Error('x'), 'errors.default' as never)).toBe(folders('errors.default' as never));
    expect(translateSearchApiError(search, new Error('x'))).toBe(hu.search.errors.default);
  });
});

describe('task history', () => {
  it('is Hungarian by default', () => {
    expect(translateTaskEvent('CREATED')).toBe('Létrehozta');
    expect(translateTaskEvent('CREATED', 'en')).toBe('Created');
    expect(translateTaskValue('DONE')).toBe('Kész');
    expect(translateTaskValue('DONE', 'en')).toBe('Done');
  });
  it('is English in a language it does not have', () => {
    expect(translateTaskEvent('CREATED', 'de' as never)).toBe('Created');
    expect(translateTaskValue('DONE', 'de' as never)).toBe('Done');
  });
  it('shows the rest as it came', () => {
    expect(translateTaskEvent('MOVED')).toBe('MOVED');
    expect(translateTaskValue('Nagy Béla')).toBe('Nagy Béla');
    expect(translateTaskValue(null)).toBeNull();
    expect(translateTaskValue('')).toBe('');
  });
});
