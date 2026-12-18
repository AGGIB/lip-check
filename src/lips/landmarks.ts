// MediaPipe Face Mesh (478-point) indices used by Lip Check.
// Reference: canonical face model in mediapipe/modules/face_geometry/data.

export const LANDMARK_COUNT_MIN = 468;

/** Outer eye corners — their distance is the scale unit for every geometric feature. */
export const EYE_OUTER_RIGHT = 33;
export const EYE_OUTER_LEFT = 263;

export const MOUTH_CORNER_RIGHT = 61;
export const MOUTH_CORNER_LEFT = 291;

/** Upper-lip thickness: (outer top, inner top) pairs — centre and both sides. */
export const UPPER_LIP_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 13],
  [37, 82],
  [267, 312],
];

/** Lower-lip thickness: (inner bottom, outer bottom) pairs. Shrinks when the lower lip rolls in (f / v). */
export const LOWER_LIP_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [14, 17],
  [87, 84],
  [317, 314],
];

/** Opening between the lips: (inner top, inner bottom) pairs. */
export const INNER_GAP_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [13, 14],
  [82, 87],
  [312, 317],
];

/** Points whose depth (z) is compared with the cheeks to estimate lip protrusion (rounding pushes lips forward). */
export const LIP_DEPTH_POINTS: readonly number[] = [0, 13, 14, 17];
export const CHEEK_DEPTH_POINTS: readonly number[] = [234, 454];

export const OUTER_LIP_RING: readonly number[] = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146,
];

export const INNER_LIP_RING: readonly number[] = [
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95,
];

/** Every index the overlay and the share clip need (lips + eyes for framing). */
export const LIP_RENDER_POINTS: readonly number[] = [...new Set([...OUTER_LIP_RING, ...INNER_LIP_RING])];
