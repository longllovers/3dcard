// Keep the portrait sheet intact; rotate and uniformly scale it to fit the pocket.
export const ENVELOPE_SIZE = { width: 2.6, height: 1.85, cardWidth: 2.1, cardHeight: 2.8, storedScale: 0.78 };
export const ENVELOPE_TIMING = { insert: 3.8, crack: 0.72, open: 3.8, handoff: 650 };
export const OPEN_FLAP = Math.PI * 0.92;

function ease(from: number, to: number, time: number) {
  const t = Math.max(0, Math.min(1, (time - from) / (to - from)));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function sampleEnvelopeMotion(stage: string, time: number) {
  const storedRotation = -Math.PI / 2;
  const clearY = ENVELOPE_SIZE.height / 2 + ENVELOPE_SIZE.cardWidth * ENVELOPE_SIZE.storedScale / 2 + 0.18;
  if (stage === "inserting") {
    const turn = ease(0.2, 1.35, time);
    const approach = ease(1.4, 1.85, time);
    const slide = ease(1.85, 2.9, time);
    return { rotation: storedRotation * turn, scale: 1 + (ENVELOPE_SIZE.storedScale - 1) * turn,
      flap: OPEN_FLAP * (1 - ease(3, 3.8, time)),
      cardY: (2.7 * (1 - approach) + clearY * approach) * (1 - slide),
      cardZ: 0.02 + 0.26 * (1 - approach), envelopeY: -0.25 * (1 - ease(1.85, 3, time)),
      cameraLift: 1 - ease(2.4, 3.8, time), reveal: 0,
      step: time < 1.4 ? "rotating" : time < 1.85 ? "aligning" : time < 3 ? "sliding" : "closing" };
  }
  if (stage === "opening") {
    const settle = ease(2.3, 3.8, time);
    const turn = ease(2.35, 3.7, time);
    return { rotation: storedRotation * (1 - turn), scale: ENVELOPE_SIZE.storedScale + (1 - ENVELOPE_SIZE.storedScale) * turn,
      flap: OPEN_FLAP * ease(0, 0.8, time),
      cardY: clearY * ease(0.65, 1.95, time) * (1 - settle),
      cardZ: 0.02 + 0.26 * ease(1.95, 2.25, time), envelopeY: -3.6 * ease(1.9, 2.85, time),
      cameraLift: ease(0, 0.8, time) * (1 - settle), reveal: settle,
      step: time < 0.65 ? "lifting" : time < 2.35 ? "extracting" : "restoring" };
  }
  return { rotation: storedRotation, scale: ENVELOPE_SIZE.storedScale, flap: 0, cardY: 0, cardZ: 0.02, envelopeY: 0, cameraLift: 0, reveal: 0, step: stage };
}
