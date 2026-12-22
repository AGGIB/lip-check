import { describe, expect, it } from 'vitest';
import { cameraSupport } from './cameraSupport';

const camera = { getUserMedia: () => Promise.reject(new Error('not asked here')) } as unknown as MediaDevices;

describe('cameraSupport', () => {
  it('finds nothing missing in a current browser', () => {
    expect(cameraSupport({ mediaDevices: camera, validate: () => true })).toBeNull();
  });

  it('notices an app window that hides the camera from the page', () => {
    expect(cameraSupport({ mediaDevices: undefined, validate: () => true })).toBe('hidden');
    expect(cameraSupport({ mediaDevices: {} as MediaDevices, validate: () => true })).toBe('hidden');
  });

  it('notices a system too old for face tracking, such as iOS before 16.4', () => {
    expect(cameraSupport({ mediaDevices: camera, validate: () => false })).toBe('outdated');
    expect(cameraSupport({ mediaDevices: undefined, validate: () => false })).toBe('outdated');
  });

  it('asks the engine about vector instructions with a module it really understands', () => {
    expect(cameraSupport({ mediaDevices: camera, validate: (bytes) => WebAssembly.validate(bytes) })).toBeNull();
  });
});
