/**
 * Lets a phone frame through only once the clock offset is known (otherwise
 * phone time would be read as laptop time) and only if it is newer than the
 * last one (the data channel is unordered).
 */
export class FrameGate {
  private lastT = -Infinity;

  accept(phoneT: number, clockReady: boolean): boolean {
    if (!clockReady || phoneT <= this.lastT) return false;
    this.lastT = phoneT;
    return true;
  }

  reset(): void {
    this.lastT = -Infinity;
  }
}
