import { useCallback, useRef, useState } from 'react';
import type { BluetoothStylusState } from '../types/folio';

interface BTDevice {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<BTServer>;
    disconnect: () => void;
  };
  addEventListener: (event: string, cb: () => void) => void;
}
interface BTServer {
  getPrimaryService: (service: string | number) => Promise<{
    getCharacteristic: (char: string | number) => Promise<{
      readValue: () => Promise<DataView>;
      startNotifications: () => Promise<void>;
      addEventListener: (event: string, cb: (e: Event) => void) => void;
    }>;
  }>;
}
interface NavigatorWithBT extends Navigator {
  bluetooth?: {
    requestDevice: (options: {
      acceptAllDevices?: boolean;
      optionalServices?: Array<string | number>;
    }) => Promise<BTDevice>;
  };
}

export function useBluetoothStylus() {
  const btSupported = typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  const deviceRef = useRef<BTDevice | null>(null);

  // NOTE: Do NOT attach a global pointerdown listener that calls setState on every stroke!
  // That caused full StudioView re-renders mid-stroke on low-end tablets.
  const [state, setState] = useState<BluetoothStylusState>({
    supported: btSupported,
    connected: false,
    connecting: false,
    deviceName: null,
    batteryLevel: null,
    error: null,
    lastEventInfo: null,
  });

  const connect = useCallback(async () => {
    const nav = navigator as NavigatorWithBT;
    if (!nav.bluetooth) {
      setState((prev) => ({
        ...prev,
        error:
          'Web Bluetooth is unavailable in this browser/frame. Native Bluetooth styluses (Apple Pencil, S-Pen, Surface Pen) still work directly via Stylus-Only mode.',
      }));
      return;
    }

    setState((prev) => ({ ...prev, connecting: true, error: null }));
    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['battery_service', 'device_information', 0x1812],
      });
      deviceRef.current = device;

      device.addEventListener('gattserverdisconnected', () => {
        setState((prev) => ({
          ...prev,
          connected: false,
          deviceName: null,
          batteryLevel: null,
        }));
      });

      let battery: number | null = null;
      if (device.gatt) {
        const server = await device.gatt.connect();
        try {
          const battService = await server.getPrimaryService('battery_service');
          const battChar = await battService.getCharacteristic('battery_level');
          const val = await battChar.readValue();
          battery = val.getUint8(0);
          try {
            await battChar.startNotifications();
            battChar.addEventListener('characteristicvaluechanged', (ev: Event) => {
              const target = ev.target as unknown as { value?: DataView };
              if (target?.value) {
                setState((prev) => ({ ...prev, batteryLevel: target.value!.getUint8(0) }));
              }
            });
          } catch {
            // Optional
          }
        } catch {
          // Optional
        }
      }

      setState((prev) => ({
        ...prev,
        connecting: false,
        connected: true,
        deviceName: device.name || 'Bluetooth Stylus',
        batteryLevel: battery,
        error: null,
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Pairing cancelled.';
      setState((prev) => ({
        ...prev,
        connecting: false,
        error: message.toLowerCase().includes('cancel') ? null : message,
      }));
    }
  }, []);

  const disconnect = useCallback(() => {
    if (deviceRef.current?.gatt?.connected) {
      deviceRef.current.gatt.disconnect();
    }
    deviceRef.current = null;
    setState((prev) => ({
      ...prev,
      connected: false,
      deviceName: null,
      batteryLevel: null,
      error: null,
    }));
  }, []);

  return { state, connect, disconnect };
}
