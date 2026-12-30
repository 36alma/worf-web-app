import {describe, expect, it} from 'vitest';
import {canDeleteGlobalPost, canDeleteGroupPost, canModifyGlobalPost, canModifyGroupPost} from '../postGuard';

describe.each([
  ['canModifyGlobalPost', canModifyGlobalPost, 'post.modify.global', 'post.modify.other.global'],
  ['canDeleteGlobalPost', canDeleteGlobalPost, 'post.delete.global', 'post.delete.other.global'],
  ['canModifyGroupPost', canModifyGroupPost, 'group.post.modify', 'group.post.modify.other'],
  ['canDeleteGroupPost', canDeleteGroupPost, 'group.post.delete', 'group.post.delete.other']
])('%s', (_name, can, base, other) => {
  it.each([
    ['own post with the base permission', 'me', 'me', {[base]: true}, true],
    ['own post without any permission', 'me', 'me', {}, false],
    ["someone else's post with the base permission", 'me', 'you', {[base]: true}, false],
    ["someone else's post with both permissions", 'me', 'you', {[base]: true, [other]: true}, true],
    ["someone else's post with the .other permission alone", 'me', 'you', {[other]: true}, false],
    ['a post while the user is not known yet', undefined, '', {[base]: true}, false]
  ])('%s', (_case, user, author, permissions, allowed) => {
    expect(can(user, author, permissions as Record<string, boolean>)).toBe(allowed);
  });
});
