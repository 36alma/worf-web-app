import {describe, expect, it, vi} from 'vitest';
import {itPassesOn, itSends} from '@/test/apiCalls';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@/lib/api/client', () => ({default: client}));

import * as files from '../files';
import * as folders from '../folders';

const rights = {can_view: true, can_download: false, can_edit: false, can_delete: false, can_share: false};
const folderRights = {...rights, can_upload: false};

describe('files', () => {
  itPassesOn(client, files, {
    startUpload: '/v1/files/upload/start',
    completeUpload: '/v1/files/upload/complete',
    listFiles: '/v1/files/list'
  });

  itSends(client, [
    ['listFiles without a filter', () => files.listFiles(), ['post', '/v1/files/list', {}]],
    ['requestDownload', () => files.requestDownload('f'), ['post', '/v1/files/download/request', {file_id: 'f'}]],
    ['getFileMetadata', () => files.getFileMetadata('f'), ['post', '/v1/files/metadata', {file_id: 'f'}]],
    ['deleteFile', () => files.deleteFile('f'), ['post', '/v1/files/delete', {file_id: 'f'}]],
    ['restoreFile', () => files.restoreFile('f'), ['post', '/v1/files/restore', {file_id: 'f'}]],
    ['permanentDeleteFile', () => files.permanentDeleteFile('f'), ['post', '/v1/files/permanent-delete', {file_id: 'f'}]],
    ['getTrash', () => files.getTrash(), ['get', '/v1/files/trash', {params: {offset: 0, limit: 20}}]],
    ['shareWithGroup', () => files.shareWithGroup('f', 'g', rights), ['post', '/v1/files/share/group', {file_id: 'f', group_id: 'g', ...rights}]],
    ['revokeGroupShare', () => files.revokeGroupShare('f', 'g'), ['post', '/v1/files/share/group/revoke', {file_id: 'f', group_id: 'g'}]],
    ['listGroupShares', () => files.listGroupShares('f'), ['post', '/v1/files/share/group/list', {file_id: 'f'}]],
    ['shareWithUser', () => files.shareWithUser('f', 'u', rights), ['post', '/v1/files/share/user', {file_id: 'f', target_user_id: 'u', ...rights}]],
    ['revokeUserShare', () => files.revokeUserShare('f', 'u'), ['post', '/v1/files/share/user/revoke', {file_id: 'f', target_user_id: 'u'}]],
    ['listUserShares', () => files.listUserShares('f'), ['post', '/v1/files/share/user/list', {file_id: 'f'}]],
    ['bulkShareWithGroup', () => files.bulkShareWithGroup(['f1', 'f2'], 'g', rights), ['post', '/v1/files/share/group/bulk', {file_ids: ['f1', 'f2'], group_id: 'g', ...rights}]],
    ['createShareLink', () => files.createShareLink('f'), ['post', '/v1/files/share/link/create', {file_id: 'f', permission: 'download', expires_at: undefined, password: undefined}]],
    ['createShareLink with everything', () => files.createShareLink('f', 'view' as never, '2027-01-01', 'pw'), ['post', '/v1/files/share/link/create', {file_id: 'f', permission: 'view', expires_at: '2027-01-01', password: 'pw'}]],
    ['revokeShareLink', () => files.revokeShareLink('l'), ['post', '/v1/files/share/link/revoke', {link_id: 'l'}]],
    ['listShareLinks', () => files.listShareLinks('f'), ['post', '/v1/files/share/link/list', {file_id: 'f'}]],
    ['getAuditLog', () => files.getAuditLog('f', 40), ['post', '/v1/files/audit/log', {file_id: 'f', offset: 40, limit: 20}]],
    ['setUserStorageLimit', () => files.setUserStorageLimit('u', 5), ['post', '/v1/files/storage/limit/user', {target_id: 'u', limit_bytes: 5, scope: 'user'}]],
    ['setGroupStorageLimit to none', () => files.setGroupStorageLimit('g', null), ['post', '/v1/files/storage/limit/group', {target_id: 'g', limit_bytes: null, scope: 'group'}]],
    ['renameFile', () => files.renameFile('f', 'n'), ['post', '/v1/files/rename', {file_id: 'f', name: 'n'}]],
    ['moveFile to the root', () => files.moveFile('f', null), ['post', '/v1/files/move', {file_id: 'f', target_folder_id: null}]],
    ['copyFile', () => files.copyFile('f', 'd'), ['post', '/v1/files/copy', {file_id: 'f', target_folder_id: 'd'}]],
    ['starFile', () => files.starFile('f'), ['post', '/v1/files/star', {file_id: 'f'}]],
    ['unstarFile', () => files.unstarFile('f'), ['post', '/v1/files/unstar', {file_id: 'f'}]],
    ['getStarred', () => files.getStarred(), ['post', '/v1/files/starred/list', {offset: 0, limit: 20}]],
    ['getSharedWithMe', () => files.getSharedWithMe(20, 10), ['post', '/v1/files/shared-with-me/list', {offset: 20, limit: 10}]],
    ['getStorageUsage', () => files.getStorageUsage(), ['post', '/v1/files/storage/usage', {scope: 'private', group_id: undefined}]],
    ['getShareGroupTargets', () => files.getShareGroupTargets('f'), ['post', '/v1/files/share/group/targets', {file_id: 'f'}]],
    ['getShareUserTargets', () => files.getShareUserTargets('f'), ['post', '/v1/files/share/user/targets', {file_id: 'f'}]],
    ['getSharedWithMeFiles', () => files.getSharedWithMeFiles({q: 'a'}), ['post', '/v1/files/shared-with-me/files', {q: 'a', offset: 0, limit: 20}]]
  ]);

  it('keeps an id or a token inside its part of the address', () => {
    expect(files.buildDownloadUrl('a/b?c')).toBe('/api/files/dl/a%2Fb%3Fc');
    expect(files.getThumbnailUrl('a/b')).toBe('/api/files/a%2Fb/thumbnail');
    expect(files.getPreviewUrl('a/b')).toBe('/api/files/a%2Fb/preview');
  });
});

describe('folders', () => {
  itSends(client, [
    ['createFolder', () => folders.createFolder({name: 'n'}), ['post', '/v1/folders/create', {scope: 'private', name: 'n'}]],
    ['createFolder in a group', () => folders.createFolder({name: 'n', scope: 'group', group_id: 'g'}), ['post', '/v1/folders/create', {scope: 'group', name: 'n', group_id: 'g'}]],
    ['renameFolder', () => folders.renameFolder('d', 'n'), ['post', '/v1/folders/rename', {folder_id: 'd', name: 'n'}]],
    ['moveFolder to the root', () => folders.moveFolder('d', null), ['post', '/v1/folders/move', {folder_id: 'd', new_parent_folder_id: null}]],
    ['copyFolder', () => folders.copyFolder('d', 't'), ['post', '/v1/folders/copy', {folder_id: 'd', target_folder_id: 't'}]],
    ['copyFolder to the root', () => folders.copyFolder('d', null), ['post', '/v1/folders/copy', {folder_id: 'd', target_folder_id: null}]],
    ['getFolderMetadata', () => folders.getFolderMetadata('d'), ['post', '/v1/folders/metadata', {folder_id: 'd'}]],
    ['listFolder', () => folders.listFolder(), ['post', '/v1/folders/list', {scope: 'private', offset: 0, limit: 20}]],
    ['listFolder of a group', () => folders.listFolder({scope: 'group', group_id: 'g', limit: 50}), ['post', '/v1/folders/list', {scope: 'group', group_id: 'g', offset: 0, limit: 50}]],
    ['deleteFolder', () => folders.deleteFolder('d'), ['post', '/v1/folders/delete', {folder_id: 'd'}]],
    ['getFolderTrash', () => folders.getFolderTrash(), ['get', '/v1/folders/trash', {params: {offset: 0, limit: 20}}]],
    ['restoreFolder', () => folders.restoreFolder('d'), ['post', '/v1/folders/restore', {folder_id: 'd'}]],
    ['permanentDeleteFolder', () => folders.permanentDeleteFolder('d'), ['post', '/v1/folders/permanent-delete', {folder_id: 'd'}]],
    ['getFolderAuditLog', () => folders.getFolderAuditLog('d'), ['post', '/v1/folders/audit/log', {folder_id: 'd', offset: 0, limit: 20}]],
    ['shareFolderWithUser', () => folders.shareFolderWithUser('d', 'u', folderRights), ['post', '/v1/folders/share/user', {folder_id: 'd', target_user_id: 'u', ...folderRights}]],
    ['revokeFolderUserShare', () => folders.revokeFolderUserShare('d', 'u'), ['post', '/v1/folders/share/user/revoke', {folder_id: 'd', target_user_id: 'u'}]],
    ['listFolderUserShares', () => folders.listFolderUserShares('d'), ['post', '/v1/folders/share/user/list', {folder_id: 'd'}]],
    ['shareFolderWithGroup', () => folders.shareFolderWithGroup('d', 'g', folderRights), ['post', '/v1/folders/share/group', {folder_id: 'd', group_id: 'g', ...folderRights}]],
    ['getFolderShareGroupTargets', () => folders.getFolderShareGroupTargets('d'), ['post', '/v1/folders/share/group/targets', {folder_id: 'd'}]],
    ['getFolderShareUserTargets', () => folders.getFolderShareUserTargets('d'), ['post', '/v1/folders/share/user/targets', {folder_id: 'd'}]],
    ['revokeFolderGroupShare', () => folders.revokeFolderGroupShare('d', 'g'), ['post', '/v1/folders/share/group/revoke', {folder_id: 'd', group_id: 'g'}]],
    ['listFolderGroupShares', () => folders.listFolderGroupShares('d'), ['post', '/v1/folders/share/group/list', {folder_id: 'd'}]],
    ['starFolder', () => folders.starFolder('d'), ['post', '/v1/folders/star', {folder_id: 'd'}]],
    ['unstarFolder', () => folders.unstarFolder('d'), ['post', '/v1/folders/unstar', {folder_id: 'd'}]]
  ]);
});
