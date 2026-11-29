interface Sample {
  rtt: number;
  offset: number;
}

const MAX_SAMPLES = 20;
const BEST_SAMPLES = 5;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Estimates the remote (phone) clock's offset from ping/pong round trips.
 * Uses only the lowest-latency samples, so Wi-Fi spikes barely move it.
 */
export class ClockSync {
  private samples: Sample[] = [];

  addSample(sentLocal: number, remoteT: number, recvLocal: number): void {
    this.samples.push({ rtt: recvLocal - sentLocal, offset: remoteT - (sentLocal + recvLocal) / 2 });
    if (this.samples.length > MAX_SAMPLES) this.samples.shift();
  }

  private best(): Sample[] {
    return [...this.samples].sort((a, b) => a.rtt - b.rtt).slice(0, BEST_SAMPLES);
  }

  /** remote − local, in ms. */
  get offset(): number | null {
    return this.samples.length ? median(this.best().map((s) => s.offset)) : null;
  }

  get rttMs(): number | null {
    return this.samples.length ? median(this.best().map((s) => s.rtt)) : null;
  }

  toLocal(remoteT: number): number {
    return remoteT - (this.offset ?? 0);
  }
}
