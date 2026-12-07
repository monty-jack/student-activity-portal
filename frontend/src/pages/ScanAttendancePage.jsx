import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { callApi } from '../api';

export default function ScanAttendancePage({ token, notify, onMarked }) {
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [camStatus, setCamStatus] = useState('Tap "Open Live Camera" or use "iPhone Camera Photo" below.');
  const [camOpen, setCamOpen] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamOpen(false);
  };

  useEffect(() => () => stopCamera(), []);

  const submitCode = (code, source) => {
    setSubmitting(true);
    callApi('apiMarkAttendanceByQr', token, { qrToken: code, source })
      .then((res) => {
        notify(res.message, 'success');
        onMarked();
      })
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setSubmitting(false));
  };

  const handlePinSubmit = (e) => {
    e.preventDefault();
    const clean = pin.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      notify('Enter a valid 4-digit code.', 'error');
      return;
    }
    submitCode(clean, 'MANUAL');
  };

  const startLiveCamera = () => {
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamStatus('Live camera blocked in this iframe. Use "Scan via Camera Photo (iPhone Friendly)" or enter the 4-digit code above.');
      return;
    }
    setCamStatus('Requesting camera permission...');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((stream) => {
        streamRef.current = stream;
        setCamOpen(true);
        const video = videoRef.current;
        video.setAttribute('playsinline', true);
        video.setAttribute('webkit-playsinline', true);
        video.muted = true;
        video.srcObject = stream;
        video.play().catch(() => {});
        setCamStatus('Camera active — point at the QR code.');

        const tick = () => {
          if (!streamRef.current) return;
          if (video.readyState >= 2) {
            const canvas = canvasRef.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height);
            if (code?.data) {
              stopCamera();
              setCamStatus('QR detected! Marking attendance...');
              submitCode(code.data.trim(), 'QR_SCAN');
              return;
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      })
      .catch(() => {
        setCamStatus('Live camera blocked by browser/iOS Safari iframe. Use "Scan via Camera Photo (iPhone Friendly)" or enter the 4-digit code above.');
      });
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCamStatus('Reading QR from photo...');
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height);
        if (code?.data) {
          setCamStatus('QR decoded! Submitting...');
          submitCode(code.data.trim(), 'QR_SCAN');
        } else {
          setCamStatus('QR not detected in photo. Enter the 4-digit code above.');
          notify('QR not detected in photo. Use the 4-digit code.', 'error');
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Quick 4-Digit Attendance Code</h3>
        <p className="muted" style={{ marginTop: 0 }}>Type the 4-digit number shown on your Admin screen (fastest on iPhone & Android):</p>
        <form onSubmit={handlePinSubmit} className="flex-gap">
          <input
            className="pin-input mono"
            type="tel"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="1234"
            required
          />
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Submitting...' : 'Mark Present'}
          </button>
        </form>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Or Scan QR Code</h3>
        <div className="flex-gap" style={{ marginBottom: 10 }}>
          <button type="button" className="btn btn-soft" onClick={startLiveCamera}>Open Live Camera</button>
          <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
            Scan via Camera Photo (iPhone Friendly)
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoUpload} />
          </label>
        </div>
        <div className="muted" style={{ marginBottom: 10 }}>{camStatus}</div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <video ref={videoRef} className={`scanner-video ${camOpen ? '' : 'hidden'}`} playsInline muted autoPlay />
          <canvas ref={canvasRef} className="hidden" />
        </div>
      </div>
    </>
  );
}
