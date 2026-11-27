'use client';

import {use} from 'react';
import {useGroupPermission} from '@/components/providers/GroupPermissionContext';
import PollDetailClient from '@/components/groups/polls/PollDetailClient';

export default function PollDetailPage({
  params
}: {
  params: Promise<{groupId: string; pollId: string; locale: string}>;
}) {
  const {isLoading, hasPermission} = useGroupPermission();
  const unwrappedParams = use(params);
  const decodedGroupId = decodeURIComponent(unwrappedParams.groupId);
  const decodedPollId = decodeURIComponent(unwrappedParams.pollId);

  if (isLoading) return null;
  if (!hasPermission('group.poll.read')) return null;

  return (
    <PollDetailClient
      groupId={decodedGroupId}
      pollId={decodedPollId}
      permissions={{
        modify: hasPermission('group.poll.modify'),
        delete: hasPermission('group.poll.delete'),
        vote: hasPermission('group.poll.vote')
      }}
    />
  );
}
