export type AxisSortDirection = 'ASC' | 'DESC';

export interface AxisSort {
  readonly field: string;
  readonly direction: AxisSortDirection;
}

/** Compare sort selections by their effective fields and directions. */
export function sameAxisSort(
  left: AxisSort | undefined,
  right: AxisSort | undefined,
): boolean {
  return Boolean(
    left && right && left.field === right.field && left.direction === right.direction,
  );
}

/** Derive the sort override for the next column interaction. */
export function nextAxisSortOverride(
  currentOverride: AxisSort | undefined,
  field: string,
): AxisSort | undefined {
  if (!currentOverride || currentOverride.field !== field) {
    return Object.freeze({ field, direction: 'ASC' });
  }
  if (currentOverride.direction === 'ASC') {
    return Object.freeze({ field, direction: 'DESC' });
  }
  return undefined;
}
