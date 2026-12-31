import {beforeEach, describe, expect, it} from 'vitest';
import {FILE_SHARE_FLAGS, FOLDER_SHARE_FLAGS, isForbidden, limitShareFlags, markForbidden, resetForbiddenCache} from '../filesGuard';

describe('forbidden-action cache', () => {
  beforeEach(() => resetForbiddenCache());

  it('is not forbidden until marked', () => {
    expect(isForbidden('file', 'delete', 'f1')).toBe(false);
  });

  it('remembers a marked action for that exact scope/action/id', () => {
    markForbidden('file', 'delete', 'f1');
    expect(isForbidden('file', 'delete', 'f1')).toBe(true);
    expect(isForbidden('file', 'rename', 'f1')).toBe(false);
    expect(isForbidden('folder', 'delete', 'f1')).toBe(false);
    expect(isForbidden('file', 'delete', 'f2')).toBe(false);
  });

  it('clears on reset', () => {
    markForbidden('file', 'delete', 'f1');
    resetForbiddenCache();
    expect(isForbidden('file', 'delete', 'f1')).toBe(false);
  });
});

describe('limitShareFlags', () => {
  it('spells out every flag and drops what cannot be granted', () => {
    const grantable = {can_view: true, can_download: false, can_edit: true, can_delete: true, can_share: false};
    expect(limitShareFlags(FILE_SHARE_FLAGS, {can_view: true, can_download: true, can_edit: true}, grantable)).toEqual({
      can_view: true,
      can_download: false,
      can_edit: true,
      can_delete: false,
      can_share: false
    });
  });

  it('has `can_upload` for folders only', () => {
    const all = {can_view: true, can_download: true, can_upload: true, can_edit: true, can_delete: true, can_share: true};
    expect(limitShareFlags(FOLDER_SHARE_FLAGS, {can_view: true}, all)).toEqual({can_view: true, can_download: false, can_upload: false, can_edit: false, can_delete: false, can_share: false});
    expect(limitShareFlags(FILE_SHARE_FLAGS, all, all)).not.toHaveProperty('can_upload');
  });
});
