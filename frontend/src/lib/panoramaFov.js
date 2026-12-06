/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// How much of the world a stored picture covers, worked out from its pixel size alone (no database column needed).
// 2:1 = a full 360° x 180° picture. Anything wider is a phone Panorama shot: phones are held upright, so the picture is about
// PHONE_VFOV degrees tall and the width follows from the shape. Pannellum shows such pictures as a partial panorama.
const PHONE_VFOV = 70;
export function panoramaView(width, height) {
  const ratio = width && height ? width / height : 2;
  if (ratio <= 2.06) return { full: true };
  let vaov = PHONE_VFOV, haov = vaov * ratio;
  if (haov > 360) { haov = 360; vaov = 360 / ratio; }
  return { full: false, haov: Math.round(haov), vaov: Math.round(vaov) };
}
