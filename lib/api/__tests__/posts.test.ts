import {describe, vi} from 'vitest';
import {itPassesOn, itSends, type SentCall} from '@/test/apiCalls';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@/lib/api/client', () => ({default: client}));

import * as posts from '../posts';

describe('posts of the first version', () => {
  itPassesOn(client, posts, {
    getGlobalPostCategories: '/v1/global/post/category/get',
    createGlobalPostCategory: '/v1/global/post/category/create',
    modifyGlobalPostCategory: '/v1/global/post/category/modify',
    getGroupPostCategories: '/v1/group/post/category/get',
    createGroupPostCategory: '/v1/group/post/category/create',
    modifyGroupPostCategory: '/v1/group/post/category/modify'
  });

  const changes = {title: '', body: 'b', category_id: 'c', is_global: true, author_id: 'a'};
  itSends(client, [
    ['getGlobalPosts', () => posts.getGlobalPosts(), ['post', '/v1/global/post/panel', {page_number: 1, load_post_number: 50}]],
    ['getGlobalPost', () => posts.getGlobalPost('p'), ['post', '/v1/global/post/get', {post_id: 'p'}]],
    ['createGlobalPost', () => posts.createGlobalPost({title: 't', body: 'b'}), ['post', '/v1/global/post/create', {title: 't', content: 'b'}]],
    ['createGlobalPost in a category', () => posts.createGlobalPost({title: 't', body: 'b', category_id: 'c'}), ['post', '/v1/global/post/create', {title: 't', content: 'b', category_id: 'c'}]],
    ['deleteGlobalPost', () => posts.deleteGlobalPost('p'), ['post', '/v1/global/post/delete', {post_id: ['p']}]],
    ['getGroupPosts', () => posts.getGroupPosts({group_id: 'g'}), ['post', '/v1/group/post/panel', {group_id: 'g', page_number: 1, load_post_number: 50}]],
    ['getGroupPost', () => posts.getGroupPost('g', 'p'), ['post', '/v1/group/post/get', {group_id: 'g', post_id: 'p'}]],
    ['createGroupPost', () => posts.createGroupPost({group_id: 'g', title: 't', body: 'b', category_id: 'c'}), ['post', '/v1/group/post/create', {group_id: 'g', title: 't', content: 'b', category_id: 'c'}]],
    ['deleteGroupPost', () => posts.deleteGroupPost('g', 'p'), ['post', '/v1/group/post/delete', {group_id: 'g', post_id: ['p']}]],
    ['modifyGroupPost, which the backend refuses as global', () => posts.modifyGroupPost({group_id: 'g', post_id: 'p', ...changes}), ['post', '/v1/group/post/modify', {group_id: 'g', post_id: 'p', title: '', content: 'b', category_id: 'c', is_global: false, author_id: 'a'}]],
    ['modifyGroupPost with no change', () => posts.modifyGroupPost({group_id: 'g', post_id: 'p'}), ['post', '/v1/group/post/modify', {group_id: 'g', post_id: 'p'}]],
    ['modifyGlobalPost', () => posts.modifyGlobalPost({post_id: 'p', ...changes}), ['post', '/v1/global/post/modify', {post_id: 'p', title: '', content: 'b', category_id: 'c', is_global: true, author_id: 'a'}]],
    ['modifyGlobalPost with no change', () => posts.modifyGlobalPost({post_id: 'p'}), ['post', '/v1/global/post/modify', {post_id: 'p'}]],
    ['deleteGlobalPostCategory', () => posts.deleteGlobalPostCategory('c'), ['post', '/v1/global/post/category/delete', {post_category_id: 'c'}]],
    ['deleteGroupPostCategory', () => posts.deleteGroupPostCategory('g', 'c'), ['post', '/v1/group/post/category/delete', {group_id: 'g', post_category_id: 'c'}]],
    ['getGroupPostReviewSettings', () => posts.getGroupPostReviewSettings('g'), ['post', '/v1/group/post/review/settings/get', {group_id: 'g'}]],
    ['setGroupPostReviewSettings', () => posts.setGroupPostReviewSettings('g', true), ['post', '/v1/group/post/review/settings/set', {group_id: 'g', required: true}]]
  ]);
});

describe.each([
  ['global', undefined],
  ['group', 'g1']
])('posts of the second version, %s', (family, groupId) => {
  const sent = (path: string, body: object = {}): SentCall => [
    'post',
    `/v1/${family}/post/${path}`,
    groupId ? {...body, group_id: groupId} : body
  ];
  const fields = {
    status: 'scheduled',
    tag_ids: [],
    publish_at: '2027-01-01T00:00:00Z',
    expires_at: '2027-02-01T00:00:00Z',
    clear_expires_at: true,
    comments_enabled: false,
    links: []
  } as const;

  itSends(client, [
    ['createPost', () => posts.createPost(groupId, {title: 't', body: 'b'}), sent('create', {title: 't', content: 'b'})],
    ['createPost with every field', () => posts.createPost(groupId, {title: 't', body: 'b', category_id: 'c', ...fields, tag_ids: [], links: []}), sent('create', {title: 't', content: 'b', category_id: 'c', ...fields})],
    ['modifyPost', () => posts.modifyPost(groupId, {post_id: 'p', title: '', body: '', category_id: 'c'}), sent('modify', {post_id: 'p', title: '', content: '', category_id: 'c'})],
    ['modifyPost with no change', () => posts.modifyPost(groupId, {post_id: 'p', clear_expires_at: false}), sent('modify', {post_id: 'p'})],
    ['getPost', () => posts.getPost(groupId, 'p'), sent('get', {post_id: 'p'})],
    ['getPostPanel', () => posts.getPostPanel(groupId), sent('panel', {page_number: 1, load_post_number: 50})],
    ['getPostPanel with filters', () => posts.getPostPanel(groupId, {page_number: 2, load_post_number: 10, status: 'draft', tag_id: 't'}), sent('panel', {page_number: 2, load_post_number: 10, status: 'draft', tag_id: 't'})],
    ['deletePost', () => posts.deletePost(groupId, 'p'), sent('delete', {post_id: ['p']})],
    ['pinPost', () => posts.pinPost(groupId, 'p', false), sent('pin', {post_id: 'p', pinned: false})],
    ['getPostTrash', () => posts.getPostTrash(groupId), sent('trash', {page_number: 1, load_post_number: 50})],
    ['restorePosts', () => posts.restorePosts(groupId, ['p']), sent('restore', {post_id: ['p']})],
    ['purgePosts', () => posts.purgePosts(groupId, ['p']), sent('purge', {post_id: ['p']})],
    ['getPostTags', () => posts.getPostTags(groupId), sent('tag/get')],
    ['createPostTag', () => posts.createPostTag(groupId, 'n'), sent('tag/create', {name: 'n'})],
    ['deletePostTag', () => posts.deletePostTag(groupId, 't'), sent('tag/delete', {tag_id: 't'})],
    ['submitPostReview', () => posts.submitPostReview(groupId, 'p'), sent('review/submit', {post_id: 'p'})],
    ['withdrawPostReview', () => posts.withdrawPostReview(groupId, 'p'), sent('review/withdraw', {post_id: 'p'})],
    ['approvePostReview', () => posts.approvePostReview(groupId, 'p'), sent('review/approve', {post_id: 'p'})],
    ['rejectPostReview', () => posts.rejectPostReview(groupId, 'p', 'why'), sent('review/reject', {post_id: 'p', comment: 'why'})],
    ['getPendingPostReviews', () => posts.getPendingPostReviews(groupId), sent('review/pending', {page_number: 1, limit: 50})],
    ['markPostsRead', () => posts.markPostsRead(groupId, ['p']), sent('read', {post_id: ['p']})],
    ['getPostUnreadCount', () => posts.getPostUnreadCount(groupId), sent('unread-count')],
    ['getPostReaders', () => posts.getPostReaders(groupId, 'p'), sent('readers', {post_id: 'p', page_number: 1, limit: 50})],
    ['getPostComments', () => posts.getPostComments(groupId, 'p'), sent('comment/get', {post_id: 'p', page_number: 1, limit: 20})],
    ['createPostComment', () => posts.createPostComment(groupId, 'p', 'c'), sent('comment/create', {post_id: 'p', content: 'c'})],
    ['createPostComment as an answer', () => posts.createPostComment(groupId, 'p', 'c', 'x'), sent('comment/create', {post_id: 'p', content: 'c', parent_id: 'x'})],
    ['modifyPostComment', () => posts.modifyPostComment(groupId, 'x', 'c'), sent('comment/modify', {comment_id: 'x', content: 'c'})],
    ['deletePostComment', () => posts.deletePostComment(groupId, 'x'), sent('comment/delete', {comment_id: 'x'})],
    ['getPostReactions', () => posts.getPostReactions(groupId, 'p'), sent('reaction/get', {post_id: 'p'})],
    ['togglePostReaction on', () => posts.togglePostReaction(groupId, {post_id: 'p', emoji: 'like'}, true), sent('reaction/set', {post_id: 'p', emoji: 'like'})],
    ['togglePostReaction off, on a comment', () => posts.togglePostReaction(groupId, {post_id: 'p', comment_id: 'x', emoji: 'sad'}, false), sent('reaction/remove', {post_id: 'p', emoji: 'sad', comment_id: 'x'})],
    ['getPostRevisions', () => posts.getPostRevisions(groupId, 'p'), sent('revision/list', {post_id: 'p', page_number: 1, limit: 20})],
    ['getPostRevision', () => posts.getPostRevision(groupId, 'p', 3), sent('revision/get', {post_id: 'p', version: 3})],
    ['restorePostRevision', () => posts.restorePostRevision(groupId, 'p', 3), sent('revision/restore', {post_id: 'p', version: 3})]
  ]);
});
