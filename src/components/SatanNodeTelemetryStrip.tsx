import React, { useEffect, useState } from 'react';

interface BatteryLike {
  level: number;
  charging: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface NetworkInfoLike {
  effectiveType?: string;
  downlink?: number;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface SatanNodeTelemetryStripProps {
  gpsAccuracyM: number | null;
}

const TITLE_HEX = '#ff1e1e';
const DATA_HEX = '#00ff41';
const TITLE_SHADOW = '0 1px 8px #000000, 0 0 10px rgba(255, 30, 30, 0.45)';
const DATA_SHADOW = '0 1px 8px #000000, 0 0 8px rgba(0, 255, 65, 0.40)';

/**
 * Module 5 — Borderless single-line monospace local device hardware & RF signal telemetry strip.
 */
export function SatanNodeTelemetryStrip({ gpsAccuracyM }: SatanNodeTelemetryStripProps) {
  const [batteryText, setBatteryText] = useState<string>('N/A');
  const [netText, setNetText] = useState<string>('ONLINE');
  const [cpuCores, setCpuCores] = useState<string>('—');

  useEffect(() => {
    if (typeof navigator !== 'undefined' && Number.isFinite(navigator.hardwareConcurrency)) {
      setCpuCores(`${navigator.hardwareConcurrency}C`);
    }

    // Battery API (Chromium / Android Chrome)
    let batteryRef: BatteryLike | null = null;
    const updateBattery = () => {
      if (!batteryRef) return;
      const pct = Math.round((batteryRef.level ?? 0) * 100);
      setBatteryText(`${pct}%${batteryRef.charging ? ' CHG' : ''}`);
    };
    const navWithBattery = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
    if (typeof navWithBattery?.getBattery === 'function') {
      navWithBattery
        .getBattery()
        .then((bat) => {
          batteryRef = bat;
          updateBattery();
          bat.addEventListener?.('levelchange', updateBattery);
          bat.addEventListener?.('chargingchange', updateBattery);
        })
        .catch(() => {
          setBatteryText('N/A');
        });
    }

    // Network Information API
    const navWithConn = navigator as Navigator & { connection?: NetworkInfoLike };
    const conn = navWithConn?.connection;
    const updateConn = () => {
      if (!conn) {
        setNetText(navigator.onLine ? 'ONLINE' : 'OFFLINE');
        return;
      }
      const eff = (conn.effectiveType || 'net').toUpperCase();
      const dl = Number.isFinite(conn.downlink) ? ` ${conn.downlink!.toFixed(1)}Mbps` : '';
      setNetText(`${eff}${dl}`);
    };
    updateConn();
    conn?.addEventListener?.('change', updateConn);
    window.addEventListener('online', updateConn);
    window.addEventListener('offline', updateConn);

    return () => {
      batteryRef?.removeEventListener?.('levelchange', updateBattery);
      batteryRef?.removeEventListener?.('chargingchange', updateBattery);
      conn?.removeEventListener?.('change', updateConn);
      window.removeEventListener('online', updateConn);
      window.removeEventListener?.('offline', updateConn);
    };
  }, []);

  const gpsText = gpsAccuracyM !== null && Number.isFinite(gpsAccuracyM) ? `±${Math.round(gpsAccuracyM)}m` : '±EST';

  return (
    <div
      className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[10px] tracking-[0.1em] uppercase font-mono select-none"
      aria-label="Local node hardware and RF telemetry"
    >
      <span>
        <span className="font-bold" style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}>BAT </span>
        <span style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>{batteryText}</span>
      </span>
      <span>
        <span className="font-bold" style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}>RF </span>
        <span style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>{netText}</span>
      </span>
      <span>
        <span className="font-bold" style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}>CPU </span>
        <span style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>{cpuCores}</span>
      </span>
      <span>
        <span className="font-bold" style={{ color: TITLE_HEX, textShadow: TITLE_SHADOW }}>GPS </span>
        <span style={{ color: DATA_HEX, textShadow: DATA_SHADOW }}>{gpsText}</span>
      </span>
    </div>
  );
}
