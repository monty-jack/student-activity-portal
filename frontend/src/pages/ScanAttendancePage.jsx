import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { callApi } from '../api';

export default function ScanAttendancePage({ token, notify, onMarked }) {
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [camActive, setCamActive] = useState(false);
  const [camStatus, setCamStatus] = useState('Tap "Start Live Camera" or "Snap QR Photo" below.');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const busyRef = useRef(false);

  const stopCamera = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const submitCode = (rawCode, source) => {
    if (busyRef.current) return;
    const clean = String(rawCode || '').replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      notify('Invalid QR/PIN. Expected a 4-digit attendance code.', 'error');
      return;
    }
    busyRef.current = true;
    setSubmitting(true);
    callApi('apiMarkAttendanceByQr', token, { qrToken: clean, source })
      .then((res) => {
        notify(res.message, 'success');
        onMarked();
      })
      .catch((e) => {
        notify(e.message, 'error');
        busyRef.current = false;
      })
      .finally(() => setSubmitting(false));
  };

  const handlePinSubmit = (e) => {
    e.preventDefault();
    submitCode(pin, 'MANUAL');
  };

  const openCameraWithFallback = async () => {
    const attempts = [
      { video: { facingMode: { exact: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
      { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
      { video: { facingMode: 'environment' }, audio: false },
      { video: true, audio: false }
    ];
    let lastErr = null;
    for (const constraints of attempts) {
      try {
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Camera unavailable');
  };

  const startLiveCamera = async () => {
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamStatus('Live camera requires HTTPS permission. Use "Snap QR Photo" or enter the 4-digit PIN above.');
      return;
    }

    setCamStatus('Starting rear camera...');
    try {
      const stream = await openCameraWithFallback();
      streamRef.current = stream;
      setCamActive(true);

      const video = videoRef.current;
      // Critical for iPhone Safari: playsInline + muted + visible BEFORE play()
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.muted = true;
      video.autoplay = true;
      video.srcObject = stream;
      await video.play();

      setCamStatus('Camera active — hold QR steady in the viewfinder.');

      const hasNativeDetector = typeof window.BarcodeDetector === 'function';
      const detector = hasNativeDetector ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;

      // Scan every 150ms on a 480px downscaled canvas (fast & battery-safe on iPhone/Android)
      timerRef.current = window.setInterval(async () => {
        if (!streamRef.current || !videoRef.current || video.readyState < 2 || busyRef.current) return;
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) return;

        try {
          if (detector) {
            const found = await detector.detect(video);
            if (found && found.length > 0 && found[0].rawValue) {
              stopCamera();
              setCamStatus('QR detected! Marking attendance...');
              submitCode(found[0].rawValue, 'QR_SCAN');
              return;
            }
          }
        } catch {}

        const scale = Math.min(1, 480 / Math.max(vw, vh));
        const cw = Math.round(vw * scale);
        const ch = Math.round(vh * scale);
        const canvas = canvasRef.current;
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(video, 0, 0, cw, ch);
        const imgData = ctx.getImageData(0, 0, cw, ch);
        const code = jsQR(imgData.data, cw, ch, { inversionAttempts: 'attemptBoth' });
        if (code && code.data) {
          stopCamera();
          setCamStatus('QR detected! Marking attendance...');
          submitCode(code.data, 'QR_SCAN');
        }
      }, 150);
    } catch (err) {
      stopCamera();
      const msg = err?.name === 'NotAllowedError'
        ? 'Camera permission denied. Allow camera in browser settings, or use "Snap QR Photo" / 4-digit PIN.'
        : 'Could not open live camera on this phone. Use "Snap QR Photo" or enter the 4-digit PIN above.';
      setCamStatus(msg);
      notify(msg, 'error');
    }
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCamStatus('Reading QR from photo...');
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        // Try 2 scales so both close-up and slightly distant iPhone photos decode cleanly
        for (const maxDim of [900, 1400]) {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          canvas.width = w;
          canvas.height = h;
          ctx.drawImage(img, 0, 0, w, h);
          const imgData = ctx.getImageData(0, 0, w, h);
          const code = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
          if (code && code.data) {
            setCamStatus('QR decoded from photo! Marking attendance...');
            submitCode(code.data, 'QR_SCAN');
            return;
          }
        }
        setCamStatus('QR not found in photo. Hold closer or enter the 4-digit PIN above.');
        notify('QR not found in photo. Enter the 4-digit PIN.', 'error');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <>
      <div className="skeuo-card">
        <h3 style={{ marginTop: 0 }}>Fast 4-Digit Attendance PIN</h3>
        <p className="muted" style={{ marginTop: 0 }}>Enter the 4-digit PIN from your Admin screen (instant on every phone):</p>
        <form onSubmit={handlePinSubmit} className="flex-gap">
          <input
            className="pin-input mono"
            type="tel"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="••••"
            required
          />
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Submitting...' : 'Mark Present'}
          </button>
        </form>
      </div>

      <div className="skeuo-card">
        <h3 style={{ marginTop: 0 }}>QR Camera Viewfinder (iPhone & Android)</h3>
        <div className="flex-gap" style={{ marginBottom: 12 }}>
          {!camActive ? (
            <button type="button" className="btn btn-primary" onClick={startLiveCamera}>Start Live Camera</button>
          ) : (
            <button type="button" className="btn btn-danger" onClick={stopCamera}>Stop Camera</button>
          )}
          <label className="btn btn-soft" style={{ cursor: 'pointer' }}>
            Snap QR Photo (iPhone Backup)
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoUpload} />
          </label>
        </div>

        <div className="skeuo-bezel">
          {/* Always mounted & visible (never display:none before play) so iOS Safari never freezes */}
          <video
            ref={videoRef}
            className="scanner-video"
            style={{ opacity: camActive ? 1 : 0.25, height: camActive ? 'auto' : 190 }}
            playsInline
            muted
            autoPlay
          />
          <div style={{ color: '#cbd5e1', fontSize: '0.84rem', textAlign: 'center' }}>{camStatus}</div>
        </div>
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </>
  );
}
