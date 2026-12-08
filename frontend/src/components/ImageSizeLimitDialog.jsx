/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved. Proprietary software.
 */
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';

export default function ImageSizeLimitDialog({ count, onClose }) {
  return (
    <Dialog open={count > 0} onClose={onClose} aria-labelledby="image-size-limit-title">
      <DialogTitle id="image-size-limit-title">Image size limit</DialogTitle>
      <DialogContent>
        <Alert severity="warning">
          {count} {count === 1 ? 'image exceeds' : 'images exceed'} 50 MB and {count === 1 ? 'was' : 'were'} not added. Please choose images no larger than 50 MB each. Other selected images are still available.
        </Alert>
      </DialogContent>
      <DialogActions><Button onClick={onClose} variant="contained">OK</Button></DialogActions>
    </Dialog>
  );
}
