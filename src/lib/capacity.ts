export interface CapacityInput {
  /** session.capacity ?? location.default_capacity */
  capacity: number;
  /** paid + pending season/session registrations covering the date */
  seasonLikeCount: number;
  /** dropin registrations that picked this date */
  dropinCountForDate: number;
}

export function spotsLeft(i: CapacityInput): number {
  return Math.max(0, i.capacity - i.seasonLikeCount - i.dropinCountForDate);
}
