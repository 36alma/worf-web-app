import {useTranslations} from 'next-intl';
import {translateApiError} from './apiError';

export type SearchTranslations = ReturnType<typeof useTranslations<'search'>>;

export function translateSearchApiError(t: SearchTranslations, error: unknown) {
  return translateApiError(t as unknown as Parameters<typeof translateApiError>[0], error, 'errors.default');
}
