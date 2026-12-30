import {describe, expect, it} from 'vitest';
import {MAX_FILE_SIZE_BYTES, MAX_IMAGE_UPLOAD_BYTES, uploadFileSchema} from '../files';

const check = (type: string, size: number, filename = 'a.bin') => {
  const file = Object.defineProperty(new File([], filename, {type}), 'size', {value: size});
  return uploadFileSchema.safeParse({filename, file}).error?.issues.map(({message}) => message) ?? [];
};

describe('uploadFileSchema', () => {
  it('accepts a file up to the limit of its type', () => {
    expect(check('application/pdf', MAX_FILE_SIZE_BYTES)).toEqual([]);
    expect(check('image/png', MAX_IMAGE_UPLOAD_BYTES)).toEqual([]);
  });
  it('refuses a larger one, with a lower limit for images', () => {
    expect(check('application/pdf', MAX_FILE_SIZE_BYTES + 1)).toEqual(['file_too_large']);
    expect(check('image/png', MAX_IMAGE_UPLOAD_BYTES + 1)).toEqual(['image_too_large']);
  });
  it.each(['text/html', 'image/svg+xml', ''])('refuses the type %j', (type) => {
    expect(check(type, 1)).toEqual(['file_type_forbidden']);
  });
  it('checks the name too', () => {
    expect(check('text/plain', 1, '../a.txt')).not.toEqual([]);
  });
});
