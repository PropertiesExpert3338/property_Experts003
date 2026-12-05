/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import Instagram from '@mui/icons-material/Instagram';
import LinkedIn from '@mui/icons-material/LinkedIn';
import WhatsApp from '@mui/icons-material/WhatsApp';
import YouTube from '@mui/icons-material/YouTube';

export const CONTACT = {
  name: 'Sahil Somani',
  phone: '+91 80100 79290',
  tel: '+918010079290',
  email: 'sahilsomani654@gmail.com',
  insta: 'https://www.instagram.com/sahiiil__01_/',
};
// Social handles shared by the desktop and mobile footers. Entries with url '' are placeholders:
// paste the real link into `url` and the icon appears (icons with an empty url are hidden, so no dead links ever show).
export const SOCIALS = [
  { label: 'Instagram', Icon: Instagram, url: CONTACT.insta },
  { label: 'LinkedIn', Icon: LinkedIn, url: '' },
  { label: 'YouTube', Icon: YouTube, url: '' },
  { label: 'WhatsApp', Icon: WhatsApp, url: '' },
];
// Footer copyright line shown by both the desktop and the mobile footer.
export const COPYRIGHT_NOTICE = '© 2026 PropertyBricks. All Rights Reserved. PropertyBricks and its logo are proprietary brand assets.';
// Shown in both footers. Keep it in step with the note on the List your property page.
export const PRIVACY_NOTICE = 'Property owners’ contact details (name, phone, residential address) are private: only the propertiesExperts team can see them, and they are never shown on a listing.';
export const GOLD = '#c49a65';
export const MUTED = '#b6c3bb';
