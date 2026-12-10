/**
 * Privacy-First Camera Presence Tracker
 * Runs strictly after explicit caregiver/user consent in-browser.
 * Never records, captures, uploads, stores images, or extracts biometric templates.
 */

export class FacePresenceTracker {
  constructor(onPresenceSample) {
    this.onPresenceSample = onPresenceSample;
    this.stream = null;
    this.videoElement = null;
    this.intervalId = null;
    this.isActive = false;
  }

  async start() {
    if (this.isActive) return { ok: true };

    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        return {
          ok: false,
          reason: 'unavailable',
          message:
            'Camera access is not available in this browser or device. All Luma activities continue normally without a camera.'
        };
      }

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, frameRate: { ideal: 10, max: 15 } },
        audio: false
      });

      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        this.videoElement = document.createElement('video');
        this.videoElement.srcObject = this.stream;
        this.videoElement.playsInline = true;
        this.videoElement.muted = true;
        if (typeof this.videoElement.play === 'function') {
          await this.videoElement.play();
        }
      }

      this.isActive = true;

      this.intervalId = setInterval(() => {
        this.sample();
      }, 500);

      return { ok: true };
    } catch (err) {
      this.stop();
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return {
          ok: false,
          reason: 'denied',
          message:
            'Camera permission was declined. Luma works completely normally without webcam access.'
        };
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return {
          ok: false,
          reason: 'unavailable',
          message:
            'No camera device was detected. All Luma games and progress tracking work normally.'
        };
      }
      return {
        ok: false,
        reason: 'error',
        message:
          'Unable to start the camera right now. Luma continues working normally without it.'
      };
    }
  }

  sample() {
    if (!this.isActive || !this.stream) return;

    const tracks = typeof this.stream.getVideoTracks === 'function' ? this.stream.getVideoTracks() : [];
    const isTrackActive = tracks.some((t) => t.readyState === 'live');
    const hasDimensions =
      this.videoElement &&
      this.videoElement.videoWidth > 0 &&
      this.videoElement.videoHeight > 0;

    const isPresent = Boolean(isTrackActive && (hasDimensions || !this.videoElement));

    if (this.onPresenceSample) {
      this.onPresenceSample(isPresent);
    }
  }

  stop() {
    this.isActive = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.stream) {
      if (typeof this.stream.getTracks === 'function') {
        this.stream.getTracks().forEach((track) => {
          if (typeof track.stop === 'function') {
            track.stop();
          }
        });
      }
      this.stream = null;
    }
    if (this.videoElement) {
      this.videoElement.srcObject = null;
      this.videoElement = null;
    }
  }
}
