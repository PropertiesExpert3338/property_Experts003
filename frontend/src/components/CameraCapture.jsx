/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, useMediaQuery, useTheme } from '@mui/material';

// Opens the camera, preferring the rear one on phones and falling back to any camera (laptops have only a front one).
async function openCamera() {
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch (e) {
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw e;
    return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  }
}

const explain = (e) => {
  switch (e?.name) {
    case 'NotAllowedError': return 'Camera permission was denied (or the site is not allowed to use the camera). Allow camera access in your browser settings, then try again.';
    case 'SecurityError': return 'The browser blocked camera access for this page. Open the site over HTTPS and allow the camera.';
    case 'NotFoundError': case 'OverconstrainedError': return 'No camera was found on this device.';
    case 'NotReadableError': case 'AbortError': return 'The camera could not be started. Close any other app that is using it and try again.';
    default: return 'Could not open the camera. Check that it is connected and not being used by another app.';
  }
};

export default function CameraCapture({ open, onClose, onCapture }) {
  // The <video> lives inside a dialog that mounts a moment after `open` changes, so it is tracked in state (callback ref)
  // instead of reading a ref when the camera stream happens to arrive.
  const [videoEl, setVideoEl] = useState(null);
  const [stream, setStream] = useState(null);
  const [ready, setReady] = useState(false);
  const [streamKey, setStreamKey] = useState(0);
  const [error, setError] = useState('');
  const [capturing, setCapturing] = useState(false);
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    let camera;
    setError(''); setReady(false); setStream(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is unavailable in this browser. Use a secure HTTPS page or choose a file instead.');
      return undefined;
    }
    openCamera()
      .then((s) => {
        if (!active) { s.getTracks().forEach((t) => t.stop()); return; }
        camera = s;
        setStream(s);
      })
      .catch((e) => { if (active) setError(explain(e)); });
    return () => {
      active = false;
      camera?.getTracks().forEach((t) => t.stop());
      setStream(null);
    };
  }, [open, streamKey]);

  // Attach the stream once both the stream and the video element exist, then start playback explicitly
  // (autoPlay alone is not reliable on iOS Safari and some Android browsers).
  useEffect(() => {
    if (!videoEl || !stream) return;
    videoEl.srcObject = stream;
    const play = () => videoEl.play?.().catch(() => { /* autoplay will retry on its own */ });
    if (videoEl.readyState >= 1) play(); else videoEl.onloadedmetadata = play;
    return () => { videoEl.onloadedmetadata = null; videoEl.srcObject = null; };
  }, [videoEl, stream]);

  const takePhoto = () => {
    const source = videoEl;
    if (!source?.videoWidth || !source.videoHeight) {
      setError('The camera is still starting. Please wait a moment and try again.');
      return;
    }
    setCapturing(true);
    const canvas = document.createElement('canvas');
    canvas.width = source.videoWidth;
    canvas.height = source.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      setCapturing(false);
      setError('Could not access the camera image. Please try again.');
      return;
    }
    context.drawImage(source, 0, 0);
    canvas.toBlob((blob) => {
      setCapturing(false);
      if (!blob) { setError('Could not capture the photo. Please try again.'); return; }
      onCapture(new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' }));
      onClose();
    }, 'image/jpeg', 0.9);
  };

  return (
    <Dialog open={open} onClose={onClose} fullScreen={fullScreen} fullWidth maxWidth="sm">
      <DialogTitle>Take photo</DialogTitle>
      <DialogContent>
        {error ? <Alert severity="error">{error}</Alert> : (
          <Box component="video" ref={setVideoEl} autoPlay playsInline muted onPlaying={() => setReady(true)}
            sx={{ display: 'block', width: '100%', minHeight: 200, maxHeight: '65vh', bgcolor: '#111', objectFit: 'contain', borderRadius: 1 }} />
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        {error
          ? <Button onClick={() => setStreamKey((key) => key + 1)}>Try again</Button>
          : <Button variant="contained" onClick={takePhoto} disabled={capturing || !ready}>{capturing ? 'Capturing…' : ready ? 'Capture photo' : 'Starting camera…'}</Button>}
      </DialogActions>
    </Dialog>
  );
}
