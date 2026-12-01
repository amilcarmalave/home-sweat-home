import QRCode from 'qrcode';
import { IDLE_STATE, type Controller, type ControllerState } from '../input/types';
import { ClockSync } from '../link/clockSync';
import { describeLinkError, isFatalDisplayError } from '../link/errors';
import { FrameGate } from '../link/frameGate';
import { hostDisplay, type DisplayLink } from '../link/peer';
import { decodeFrame, type Message } from '../link/protocol';
import { acceptConnection, cameraUrl, linkStatus, newRoomId, type LinkStatus } from '../link/room';
import { AutoCalibrator, type AutoCalState } from '../tracking/autoCalibrate';
import type { Calibration } from '../tracking/calibration';
import type { DetectorConfig } from '../tracking/config';
import { PoseActionDetector } from '../tracking/detector';
import { FRAMING_TEXT } from '../tracking/framing';
import type { PoseFrame } from '../tracking/pose';
import { describeCameraError, startPoseSource, type PoseSource } from '../tracking/poseSource';

export type BodySource = 'phone' | 'local';

export interface BodyStatus {
  text: string;
  sub?: string;
  error?: boolean;
  /** Suggested fix the page may offer as a button. */
  action?: 'useLocal' | 'retryLocal';
  /** The pairing QR code should be visible. */
  showPair?: boolean;
  /** 0..1 while calibrating. */
  progress?: number;
}

export interface BodySessionOptions {
  /** Shows the laptop camera when that source is used (mirrored by the page's CSS). */
  video: HTMLVideoElement;
  /** Every pose frame, already in this device's clock (for skeletons and recordings). */
  onFrame?: (f: PoseFrame) => void;
  onCalibrated?: (cal: Calibration) => void;
  diveMode?: DetectorConfig['diveMode'];
}

const PING_INTERVAL_MS = 1000;
const CALIBRATED_BANNER_MS = 2000;

/**
 * The body as a controller: pairs with the phone camera (or uses this device's
 * camera), keeps clocks in sync, calibrates by itself and runs the detector.
 * Shared by the display page and the game.
 */
export class BodySession implements Controller {
  readonly id = 'camera';
  source: BodySource | null = null;
  pairUrl: string | null = null;
  phoneStatus: Extract<Message, { type: 'status' }> | null = null;
  local: PoseSource | null = null;
  calibration: Calibration | null = null;
  calState: AutoCalState = { status: 'framing', hint: 'no-body', progress: 0 };
  lastFrame: PoseFrame | null = null;
  /** Whether the last poll saw the player (readable without polling again). */
  lastTracked = false;

  private readonly opts: BodySessionOptions;
  private diveMode: DetectorConfig['diveMode'];
  private link: DisplayLink | null = null;
  private activePhone: string | null = null;
  private lastPhoneMsgAt: number | null = null;
  private linkError: { title: string; detail: string } | null = null;
  private localError: { title: string; detail: string } | null = null;
  private pingTimer = 0;
  private pingId = 0;
  private clock = new ClockSync();
  private readonly gate = new FrameGate();
  private readonly autoCal = new AutoCalibrator();
  private calibratedAt = 0;
  private detector: PoseActionDetector | null = null;

  constructor(opts: BodySessionOptions) {
    this.opts = opts;
    this.diveMode = opts.diveMode ?? 'prone';
  }

  // ---------- sources ----------

  async setSource(next: BodySource, pageHref = location.href): Promise<void> {
    this.stop();
    this.source = next;
    this.recalibrate();
    this.lastFrame = null;
    if (next === 'phone') this.startPhone(pageHref);
    else await this.startLocal();
  }

  /** Draw the pairing QR code for the current room onto a canvas. */
  async drawPairCode(canvas: HTMLCanvasElement, width = 360): Promise<void> {
    if (this.pairUrl) await QRCode.toCanvas(canvas, this.pairUrl, { width, margin: 1 });
  }

  private startPhone(pageHref: string) {
    const room = newRoomId();
    this.pairUrl = cameraUrl(pageHref, room);
    this.linkError = null;
    this.link = hostDisplay(room, {
      onReady: () => {},
      onConnect: (id) => {
        const decision = acceptConnection(this.activePhone, this.linkState(performance.now()) as LinkStatus);
        if (decision === 'reject') {
          this.link?.reject(id);
          return;
        }
        if (decision === 'replace' && this.activePhone) this.link?.drop(this.activePhone);
        this.activePhone = id;
        this.link?.setActive(id);
        this.lastPhoneMsgAt = performance.now();
        this.linkError = null;
        // New phone page = new clock origin and maybe a new position: start fresh.
        this.clock = new ClockSync();
        this.gate.reset();
        this.phoneStatus = null;
        this.recalibrate();
        for (let i = 0; i < 3; i++) setTimeout(() => this.sendPing(), i * 150);
      },
      onDisconnect: (id) => {
        if (id !== this.activePhone) return;
        this.activePhone = null;
        this.link?.setActive(null);
        this.lastPhoneMsgAt = null;
        this.phoneStatus = null;
      },
      onMessage: (m, from) => {
        if (from !== this.activePhone) return;
        this.lastPhoneMsgAt = performance.now();
        switch (m.type) {
          case 'frame':
            if (this.gate.accept(m.t, this.clock.offset !== null)) {
              this.onFrame(decodeFrame(m, (t) => this.clock.toLocal(t)));
            }
            break;
          case 'noPose':
            this.onNoPose();
            break;
          case 'pong':
            this.clock.addSample(m.t, m.remoteT, performance.now());
            break;
          case 'status':
            this.phoneStatus = m;
            break;
        }
      },
      onError: (e) => {
        // Only failures that stop pairing take over the screen; others recover on their own.
        if (isFatalDisplayError(e)) this.linkError = describeLinkError(e);
        else console.warn('pairing service:', e);
      },
      onConnError: (e, from) => console.warn('phone connection', from, e),
    });
    this.pingTimer = window.setInterval(() => this.sendPing(), PING_INTERVAL_MS);
  }

  private sendPing() {
    this.link?.send({ type: 'ping', id: this.pingId++, t: performance.now() });
  }

  private async startLocal() {
    this.localError = null;
    try {
      const started = await startPoseSource({
        video: this.opts.video,
        onFrame: (f) => this.onFrame(f),
        onNoPose: () => this.onNoPose(),
      });
      if (this.source !== 'local') {
        started.stop(); // switched away while the camera was starting
        return;
      }
      this.local = started;
      this.opts.video.hidden = false;
    } catch (err) {
      this.localError = describeCameraError(err);
    }
  }

  /** Stop the current source (the session can be started again). */
  stop(): void {
    clearInterval(this.pingTimer);
    this.link?.close();
    this.link = null;
    this.activePhone = null;
    this.lastPhoneMsgAt = null;
    this.phoneStatus = null;
    this.linkError = null;
    this.pairUrl = null;
    this.local?.stop();
    this.local = null;
    this.opts.video.hidden = true;
  }

  // ---------- frames and calibration ----------

  private onFrame(f: PoseFrame) {
    this.lastFrame = f;
    if (!this.calibration) {
      this.calState = this.autoCal.push(f);
      if (this.calState.status === 'done' && this.calState.calibration) this.setCalibration(this.calState.calibration);
    }
    this.detector?.update(f);
    this.opts.onFrame?.(f);
  }

  private onNoPose() {
    this.lastFrame = null;
    if (!this.calibration) this.calState = this.autoCal.push(null);
  }

  private setCalibration(cal: Calibration) {
    this.calibration = cal;
    this.calibratedAt = performance.now();
    this.makeDetector();
    this.opts.onCalibrated?.(cal);
  }

  private makeDetector() {
    if (this.calibration) this.detector = new PoseActionDetector(this.calibration, { diveMode: this.diveMode });
  }

  recalibrate(): void {
    this.calibration = null;
    this.detector = null;
    this.autoCal.reset();
    this.calState = { status: 'framing', hint: 'no-body', progress: 0 };
  }

  setDiveMode(mode: DetectorConfig['diveMode']): void {
    this.diveMode = mode;
    this.makeDetector();
  }

  get ready(): boolean {
    return this.detector !== null;
  }

  // ---------- status ----------

  /** 'local' for this device's camera, else the phone link state. */
  linkState(now: number): LinkStatus | 'local' {
    if (this.source === 'local') return 'local';
    return linkStatus(this.activePhone !== null, this.lastPhoneMsgAt, now);
  }

  get rttMs(): number | null {
    return this.clock.rttMs;
  }

  /** Camera picture width / height, for drawing the skeleton undistorted. */
  get aspect(): number {
    if (this.source === 'local') return (this.opts.video.videoWidth || 4) / (this.opts.video.videoHeight || 3);
    return this.phoneStatus?.aspect ?? 4 / 3;
  }

  get lastCaptureT(): number {
    return this.detector?.lastCaptureT ?? 0;
  }

  describeSource(): string {
    return this.source === 'phone' ? `phone: ${this.phoneStatus?.lens ?? '?'}` : 'local camera';
  }

  /** Something stops play (pairing, connection, camera): show it instead of anything else. */
  blockingStatus(now: number): BodyStatus | null {
    if (!this.source) return { text: 'Choose a camera' };
    if (this.source === 'phone') {
      if (this.linkError) return { text: this.linkError.title, sub: this.linkError.detail, error: true, action: 'useLocal' };
      const ls = this.linkState(now);
      if (ls === 'waiting') return { text: 'Scan the code with your phone', showPair: true };
      if (ls === 'stale') return { text: 'Phone disconnected', sub: 'Reopen the camera page on your phone', error: true };
    } else {
      if (this.localError) return { text: this.localError.title, sub: this.localError.detail, error: true, action: 'retryLocal' };
      if (!this.local) return { text: 'Starting camera…' };
    }
    return null;
  }

  /** Calibration progress, the "Calibrated!" banner, or "Can't see you". Empty text when all is well. */
  calibrationStatus(now: number): BodyStatus {
    if (!this.calibration) {
      if (this.calState.status === 'framing') return { text: FRAMING_TEXT[this.calState.hint ?? 'no-body'] };
      return { text: 'Hold still…', sub: 'Calibrating', progress: this.calState.progress };
    }
    if (now - this.calibratedAt < CALIBRATED_BANNER_MS) return { text: 'Calibrated! Go!' };
    if (!this.lastTracked) return { text: "Can't see you", sub: 'Step back into view' };
    return { text: '' };
  }

  status(now: number): BodyStatus {
    return this.blockingStatus(now) ?? this.calibrationStatus(now);
  }

  // ---------- Controller ----------

  poll(now: number): ControllerState {
    const live = this.detector && this.linkState(now) !== 'stale' && this.linkState(now) !== 'waiting';
    if (!live) {
      this.lastTracked = false;
      return { ...IDLE_STATE, tracked: false, confidence: 0, events: [] };
    }
    const s = this.detector!.poll(now);
    this.lastTracked = s.tracked;
    return s;
  }

  dispose(): void {
    this.stop();
  }
}
