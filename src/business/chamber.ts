import type { BreakRequest, FloorState, User } from '../types';

export function canManageFloor(can: (permission: string) => boolean) {
  return can('speaking.manage') || can('meetings.manage');
}

export function canManageBreaks(can: (permission: string) => boolean) {
  return canManageFloor(can) || can('attendance.manage');
}

export function isChamberStaff(can: (permission: string) => boolean) {
  return can('meetings.manage') || can('attendance.manage');
}

export function mustRegisterAttendance(user: User | null, attendance: string | null | undefined) {
  return Boolean(user?.membershipId) && attendance !== 'in';
}

export function findMyActiveBreak(rows: BreakRequest[]) {
  return rows.find((item) => item.mine && (item.status === 'requested' || item.status === 'approved')) ?? null;
}

export function listStaffBreaks(rows: BreakRequest[]) {
  return rows.filter((item) => item.status === 'requested' || item.status === 'approved');
}

export function findMyQueuedRequest(floor: FloorState | null) {
  return (floor?.queue ?? []).find((item) => item.mine && item.status === 'queued') ?? null;
}

export function memberShouldLeave(staff: boolean, state: string) {
  return !staff && state !== 'open';
}
