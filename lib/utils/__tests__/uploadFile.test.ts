import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const api = vi.hoisted(() => ({startUpload: vi.fn(), completeUpload: vi.fn()}));
vi.mock('@/lib/api/files', () => api);

import {uploadFile} from '../uploadFile';

describe('uploadFile', () => {
  const file = new File(['hello'], 'a.txt', {type: 'text/plain'});
  const send = vi.fn<typeof fetch>();

  beforeEach(() => {
    api.startUpload.mockReset().mockResolvedValue({
      data: {upload_id: 'u1', file_id: 'f1', presigned_post_url: 'https://storage.test', presigned_post_fields: {key: 'k', policy: 'p'}}
    });
    api.completeUpload.mockReset().mockResolvedValue({});
    send.mockReset().mockResolvedValue(new Response(null, {status: 204}));
    vi.stubGlobal('fetch', send);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('announces the file, sends it to the storage, closes the upload and gives the id', async () => {
    await expect(uploadFile(file, {scope: 'group', groupId: 'g1', folderId: 'd1'})).resolves.toBe('f1');

    expect(api.startUpload).toHaveBeenCalledWith({
      filename: 'a.txt',
      mime_type: 'text/plain',
      scope: 'group',
      group_id: 'g1',
      folder_id: 'd1'
    });
    const [url, init] = send.mock.calls[0];
    expect([url, init?.method]).toEqual(['https://storage.test', 'POST']);
    // The storage ignores every field that comes after the file.
    expect([...(init?.body as FormData).keys()]).toEqual(['key', 'policy', 'file']);
    expect(api.completeUpload).toHaveBeenCalledWith({upload_id: 'u1', file_id: 'f1', original_name: 'a.txt'});
  });

  it('names no group for a private file', async () => {
    await uploadFile(file, {scope: 'private', groupId: 'g1'});
    expect(api.startUpload.mock.calls[0][0].group_id).toBeUndefined();
  });

  it('does not report a file as uploaded that the storage refused', async () => {
    send.mockResolvedValue(new Response(null, {status: 403}));
    await expect(uploadFile(file, {scope: 'private'})).rejects.toThrow('presigned_post_failed_403');
    expect(api.completeUpload).not.toHaveBeenCalled();
  });
});
