/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, useMediaQuery, useTheme } from '@mui/material';

export default function CameraCapture({ open, onClose, onCapture }) {
  const video = useRef(null);
  const [streamKey, setStreamKey] = useState(0);
  const [error, setError] = useState('');
  const [capturing, setCapturing] = useState(false);
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    let stream;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is unavailable in this browser. Use a secure HTTPS page or choose a file instead.');
      return undefined;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((camera) => {
        if (!active) { camera.getTracks().forEach((track) => track.stop()); return; }
        stream = camera;
        if (video.current) video.current.srcObject = camera;
      })
      .catch((e) => {
        if (active) setError(e.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in your browser settings, then try again.'
          : 'Could not open the camera. Check that it is connected and not being used by another app.');
      });
    return () => {
      active = false;
      stream?.getTracks().forEach((track) => track.stop());
      if (video.current) video.current.srcObject = null;
    };
  }, [open, streamKey]);

  const takePhoto = () => {
    const source = video.current;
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
          <Box component="video" ref={video} autoPlay playsInline muted sx={{ display: 'block', width: '100%', maxHeight: '65vh', bgcolor: '#111', objectFit: 'contain', borderRadius: 1 }} />
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        {error
          ? <Button onClick={() => setStreamKey((key) => key + 1)}>Try again</Button>
          : <Button variant="contained" onClick={takePhoto} disabled={capturing}>{capturing ? 'Capturing…' : 'Capture photo'}</Button>}
      </DialogActions>
    </Dialog>
  );
}
