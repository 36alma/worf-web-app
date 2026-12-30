import {describe, expect, it} from 'vitest';
import {groupRoutePermissionRequirements, hasPermissionRequirement, navPermissionRequirements, systemRoutePermissionRequirements} from '../access';

describe('hasPermissionRequirement', () => {
  it('lets everyone in where nothing is required', () => {
    expect(hasPermissionRequirement({}, null)).toBe(true);
    expect(hasPermissionRequirement({}, {})).toBe(true);
  });

  it.each([
    [{a: true, b: true}, 'strict', true],
    [{a: true}, 'strict', false],
    [{a: true}, 'explicit', true],
    [{a: true, b: false}, 'explicit', false]
  ] as const)('allOf a and b with %j is %s → %s', (permissions, mode, allowed) => {
    expect(hasPermissionRequirement(permissions, {allOf: ['a', 'b']}, {mode})).toBe(allowed);
  });

  it.each([
    [{b: true}, 'strict', true],
    [{}, 'strict', false],
    [{}, 'explicit', true],
    [{a: false}, 'explicit', true],
    [{a: false, b: false}, 'explicit', false]
  ] as const)('anyOf a or b with %j is %s → %s', (permissions, mode, allowed) => {
    expect(hasPermissionRequirement(permissions as Record<string, boolean>, {anyOf: ['a', 'b']}, {mode})).toBe(allowed);
  });
});

describe('requirement tables', () => {
  it('asks the same for a page as for the menu entry that leads to it', () => {
    for (const [route, requirement] of Object.entries(systemRoutePermissionRequirements)) {
      expect(requirement, route).toEqual(navPermissionRequirements[route as keyof typeof navPermissionRequirements]);
    }
  });
  it('names a group permission for every page of a group that shows its content', () => {
    for (const route of ['tasks', 'minutes', 'polls', 'calendar', 'posts', 'roles', 'permissions']) {
      expect(groupRoutePermissionRequirements[route]?.anyOf?.every((name) => name.startsWith('group.')), route).toBe(true);
    }
  });
});
