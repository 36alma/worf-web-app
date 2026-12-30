import {describe, vi} from 'vitest';
import {itPassesOn, itSends} from '@/test/apiCalls';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@/lib/api/client', () => ({default: client}));

import * as calendar from '../calendar';
import * as dashboard from '../dashboard';
import * as minutes from '../minutes';
import * as notifications from '../notifications';
import * as polls from '../polls';
import * as sprints from '../sprints';
import * as tasks from '../tasks';

describe('calendar', () => {
  itPassesOn(client, calendar, {
    createGlobalCalendarEvent: '/v1/global/calendar/event/create',
    modifyGlobalCalendarEvent: '/v1/global/calendar/event/modify',
    deleteGlobalCalendarEvent: '/v1/global/calendar/event/delete',
    getGroupCalendars: '/v1/group/calendar/get',
    createGroupCalendar: '/v1/group/calendar/create',
    modifyGroupCalendar: '/v1/group/calendar/modify',
    deleteGroupCalendar: '/v1/group/calendar/delete',
    getGroupCalendarEvents: '/v1/group/calendar/event/get',
    createGroupCalendarEvent: '/v1/group/calendar/event/create',
    modifyGroupCalendarEvent: '/v1/group/calendar/event/modify',
    deleteGroupCalendarEvent: '/v1/group/calendar/event/delete'
  });
});

describe('dashboard', () => {
  itPassesOn(client, dashboard, {
    listAllTasks: '/v1/task/panel/all',
    listUpcomingEvents: '/v1/group/calendar/upcoming/all',
    getDashboardActivity: '/v1/dashboard/activity'
  });
  itSends(client, [
    ['getDashboardSummary', () => dashboard.getDashboardSummary(), ['post', '/v1/dashboard/summary', {}]],
    ['listAllTasks without filters', () => dashboard.listAllTasks(), ['post', '/v1/task/panel/all', {}]],
    ['listUpcomingEvents without a window', () => dashboard.listUpcomingEvents(), ['post', '/v1/group/calendar/upcoming/all', {}]],
    ['getDashboardActivity without filters', () => dashboard.getDashboardActivity(), ['post', '/v1/dashboard/activity', {}]]
  ]);
});

describe('minutes', () => {
  itPassesOn(client, minutes, {
    listMinutes: '/v1/minutes/list',
    getMinutes: '/v1/minutes/get',
    getMinutesVersions: '/v1/minutes/versions',
    restoreMinutesVersion: '/v1/minutes/restore',
    recallMinutes: '/v1/minutes/recall',
    listWitnessCandidates: '/v1/minutes/witness/candidates',
    listMinuteTakerCandidates: '/v1/minutes/minute-taker/candidates',
    listPendingWitnessMinutes: '/v1/minutes/witness/pending',
    listAllPendingWitnessMinutes: '/v1/minutes/witness/pending/all',
    createMinutes: '/v1/minutes/create',
    modifyMinutes: '/v1/minutes/modify',
    deleteMinutes: '/v1/minutes/delete',
    archiveMinutes: '/v1/minutes/archive',
    unarchiveMinutes: '/v1/minutes/unarchive',
    listMinutesTrash: '/v1/minutes/trash/list',
    restoreDeletedMinutes: '/v1/minutes/trash/restore',
    addMinutesTags: '/v1/minutes/tag/add',
    removeMinutesTags: '/v1/minutes/tag/remove',
    listMinutesTags: '/v1/minutes/tag/list',
    createAgendaItem: '/v1/minutes/agenda-item/create',
    modifyAgendaItem: '/v1/minutes/agenda-item/modify',
    deleteAgendaItem: '/v1/minutes/agenda-item/delete',
    searchMentionUsers: '/v1/minutes/mentions/search-users',
    addParticipant: '/v1/minutes/participant/add',
    modifyParticipant: '/v1/minutes/participant/modify',
    removeParticipant: '/v1/minutes/participant/remove',
    getParticipantCalendarCandidates: '/v1/minutes/participant/calendar-candidates',
    confirmParticipantsFromEvent: '/v1/minutes/participant/confirm-from-event',
    linkAttachment: '/v1/minutes/attachment/link',
    unlinkAttachment: '/v1/minutes/attachment/unlink',
    exportMinutesPdf: '/v1/minutes/export/pdf',
    finalizeMinutes: '/v1/minutes/finalize',
    castWitnessVote: '/v1/minutes/witness/vote',
    reviseMinutes: '/v1/minutes/revise',
    analyzeMinutesImport: '/v1/minutes/import/analyze',
    confirmMinutesImport: '/v1/minutes/import/confirm'
  });
  itSends(client, [
    ['listAllPendingWitnessMinutes without a page', () => minutes.listAllPendingWitnessMinutes(), ['post', '/v1/minutes/witness/pending/all', {}]]
  ]);
});

describe('notifications', () => {
  itPassesOn(client, notifications, {
    setNotificationPreferences: '/v1/notification/preferences/set',
    resetNotificationPreferences: '/v1/notification/preferences/reset',
    listInbox: '/v1/notification/inbox/list',
    actionInboxItem: '/v1/notification/inbox/action',
    markInboxRead: '/v1/notification/inbox/read',
    archiveInboxItems: '/v1/notification/inbox/archive',
    deleteInboxItems: '/v1/notification/inbox/delete'
  });
  itSends(client, [
    ['getNotificationPreferences', () => notifications.getNotificationPreferences(), ['post', '/v1/notification/preferences/get', {}]],
    ['resetNotificationPreferences for every group', () => notifications.resetNotificationPreferences(), ['post', '/v1/notification/preferences/reset', {}]],
    ['countInboxUnread', () => notifications.countInboxUnread(), ['post', '/v1/notification/inbox/count', {}]]
  ]);
});

describe('polls', () => {
  itPassesOn(client, polls, {
    listPolls: '/v1/poll/list',
    getPoll: '/v1/poll/get',
    createPoll: '/v1/poll/create',
    modifyPoll: '/v1/poll/modify',
    activatePoll: '/v1/poll/activate',
    closePoll: '/v1/poll/close',
    deletePoll: '/v1/poll/delete',
    addPollOption: '/v1/poll/option/add',
    modifyPollOption: '/v1/poll/option/modify',
    reorderPollOptions: '/v1/poll/option/reorder',
    deletePollOption: '/v1/poll/option/delete',
    castVote: '/v1/vote/cast'
  });
});

describe('sprints', () => {
  itPassesOn(client, sprints, {
    getSprintList: '/v1/sprint/list',
    getSprint: '/v1/sprint/get',
    createSprint: '/v1/sprint/create',
    modifySprint: '/v1/sprint/modify',
    deleteSprint: '/v1/sprint/delete',
    startSprint: '/v1/sprint/start',
    closeSprint: '/v1/sprint/close'
  });
});

describe('tasks', () => {
  itPassesOn(client, tasks, {
    getTaskPanel: '/v1/task/panel',
    getTask: '/v1/task/get',
    createTask: '/v1/task/create',
    modifyTask: '/v1/task/modify',
    deleteTask: '/v1/task/delete',
    getTaskComments: '/v1/task/comment/get',
    createTaskComment: '/v1/task/comment/create',
    modifyTaskComment: '/v1/task/comment/modify',
    deleteTaskComment: '/v1/task/comment/delete',
    createTaskCategory: '/v1/task/category/create',
    getTaskCategories: '/v1/task/category/get',
    modifyTaskCategory: '/v1/task/category/modify',
    deleteTaskCategory: '/v1/task/category/delete',
    getTaskHistory: '/v1/task/history/get'
  });
});
