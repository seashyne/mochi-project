// Real browser audio output (headphones/speakers) & microphone enumeration + live mic level testing

import { useCallback, useEffect, useRef, useState } from 'react';

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export interface AudioDevicesState {
  outputs: AudioDeviceOption[];
  inputs: AudioDeviceOption[];
  hasDeviceLabels: boolean;
  supportsSinkSelection: boolean;
  micLevel: number;
  isMicTesting: boolean;
  scanError: string | null;
  refreshDevices: () => Promise<void>;
  requestPermissionAndScan: () => Promise<void>;
  toggleMicTest: (deviceId: string, muted: boolean) => Promise<void>;
  stopMicTest: () => void;
}

function mapDevices(list: MediaDeviceInfo[], kind: 'audiooutput' | 'audioinput', defaultLabel: string): AudioDeviceOption[] {
  const seen = new Set<string>();
  const out: AudioDeviceOption[] = [{ deviceId: 'default', label: defaultLabel }];
  let counter = 1;
  for (const dev of list) {
    if (dev.kind !== kind || !dev.deviceId || dev.deviceId === 'default' || seen.has(dev.deviceId)) continue;
    seen.add(dev.deviceId);
    const fallback = `${kind === 'audiooutput' ? 'Output' : 'Microphone'} ${counter++}`;
    out.push({ deviceId: dev.deviceId, label: dev.label?.trim() || fallback });
  }
  return out;
}

export function useAudioDevices(defaultLabel = 'System Default'): AudioDevicesState {
  const [outputs, setOutputs] = useState<AudioDeviceOption[]>([{ deviceId: 'default', label: defaultLabel }]);
  const [inputs, setInputs] = useState<AudioDeviceOption[]>([{ deviceId: 'default', label: defaultLabel }]);
  const [hasDeviceLabels, setHasDeviceLabels] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [isMicTesting, setIsMicTesting] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);

  const supportsSinkSelection =
    typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype;

  const stopMicTest = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (ctxRef.current) {
      void ctxRef.current.close().catch(() => undefined);
      ctxRef.current = null;
    }
    setIsMicTesting(false);
    setMicLevel(0);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const labeled = devices.some((d) => (d.kind === 'audioinput' || d.kind === 'audiooutput') && Boolean(d.label));
      setHasDeviceLabels(labeled);
      setOutputs(mapDevices(devices, 'audiooutput', defaultLabel));
      setInputs(mapDevices(devices, 'audioinput', defaultLabel));
    } catch {
      // Safe fallback on restricted environments
    }
  }, [defaultLabel]);

  const requestPermissionAndScan = useCallback(async () => {
    setScanError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      tempStream.getTracks().forEach((t) => t.stop());
      await refreshDevices();
    } catch (err: unknown) {
      setScanError(err instanceof Error ? err.message : 'Microphone permission denied');
      await refreshDevices();
    }
  }, [refreshDevices]);

  const toggleMicTest = useCallback(
    async (deviceId: string, muted: boolean) => {
      if (isMicTesting || muted) {
        stopMicTest();
        if (muted) return;
      }
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
      setScanError(null);
      try {
        const audioConstraint: MediaTrackConstraints | boolean =
          deviceId && deviceId !== 'default' ? { deviceId: { exact: deviceId } } : true;
        const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const ctx = new Ctor();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);

        streamRef.current = stream;
        ctxRef.current = ctx;
        setIsMicTesting(true);
        await refreshDevices();

        const data = new Uint8Array(analyser.frequencyBinCount);
        const sample = () => {
          if (!ctxRef.current) return;
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i += 1) {
            const dev = Math.abs(data[i] - 128) / 128;
            if (dev > peak) peak = dev;
          }
          setMicLevel(Math.min(100, Math.round(peak * 220)));
          rafRef.current = requestAnimationFrame(sample);
        };
        rafRef.current = requestAnimationFrame(sample);
      } catch (err: unknown) {
        stopMicTest();
        setScanError(err instanceof Error ? err.message : 'Could not access microphone');
      }
    },
    [isMicTesting, refreshDevices, stopMicTest]
  );

  useEffect(() => {
    void refreshDevices();
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return () => stopMicTest();
    const onChange = () => void refreshDevices();
    md.addEventListener('devicechange', onChange);
    return () => {
      md.removeEventListener('devicechange', onChange);
      stopMicTest();
    };
  }, [refreshDevices, stopMicTest]);

  return {
    outputs,
    inputs,
    hasDeviceLabels,
    supportsSinkSelection,
    micLevel,
    isMicTesting,
    scanError,
    refreshDevices,
    requestPermissionAndScan,
    toggleMicTest,
    stopMicTest
  };
}
