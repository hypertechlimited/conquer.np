import React, { useEffect, useRef, useState } from 'react';
import { getChokePoints } from '../game/simulation';
import { PLAYABLE_HALF_D, PLAYABLE_HALF_W } from '../game/terrainMath';
import type { MatchSnapshot } from '../game/types';

interface MinimapProps {
  snapshot: MatchSnapshot | null;
  selfFactionId?: string;
  cameraRect: { x: number; z: number; spanX: number; spanZ: number };
  onJump: (x: number, z: number) => void;
}

const W = 216;
const H = 128;

function toMiniX(wx: number): number {
  return ((wx + PLAYABLE_HALF_W) / (PLAYABLE_HALF_W * 2)) * W;
}
function toMiniY(wz: number): number {
  return ((wz + PLAYABLE_HALF_D) / (PLAYABLE_HALF_D * 2)) * H;
}

export const Minimap: React.FC<MinimapProps> = ({
  snapshot,
  selfFactionId,
  cameraRect,
  onJump,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showSupplyOverlay, setShowSupplyOverlay] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Three ecological belts of Nepal
    ctx.fillStyle = '#dce6ef'; // Himalaya north
    ctx.fillRect(0, 0, W, H * 0.28);
    ctx.fillStyle = '#537b50'; // Pahad hills
    ctx.fillRect(0, H * 0.28, W, H * 0.42);
    ctx.fillStyle = '#8fa456'; // Terai plains
    ctx.fillRect(0, H * 0.7, W, H * 0.3);

    // Subtle river bands
    ctx.strokeStyle = 'rgba(63, 136, 181, 0.78)';
    ctx.lineWidth = 2.5;
    [-22, 2, 30].forEach((rx) => {
      ctx.beginPath();
      ctx.moveTo(toMiniX(rx), 0);
      ctx.lineTo(toMiniX(rx + 2), H);
      ctx.stroke();
    });

    if (snapshot) {
      // Supply corridor & choke-point tracking overlay
      if (showSupplyOverlay) {
        // Dashed East-West highway corridor hint
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 242, 235, 0.34)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(toMiniX(-46), toMiniY(7));
        ctx.lineTo(toMiniX(-29), toMiniY(-13));
        ctx.lineTo(toMiniX(-7), toMiniY(-5));
        ctx.lineTo(toMiniX(12), toMiniY(-1));
        ctx.lineTo(toMiniX(41), toMiniY(9));
        ctx.stroke();
        ctx.restore();

        // Linked trench networks
        for (const tl of snapshot.trenchLinks) {
          ctx.strokeStyle = tl.tier === 3 ? '#f4c84d' : tl.tier === 2 ? '#6cb8ff' : '#7ce0a8';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(toMiniX(tl.ax), toMiniY(tl.az));
          ctx.lineTo(toMiniX(tl.bx), toMiniY(tl.bz));
          ctx.stroke();
        }

        // Active convoy route lines (depot -> truck -> destination province)
        for (const c of snapshot.convoys) {
          const fromB = snapshot.buildings.find((b) => b.id === c.fromBuildingId);
          const destP = snapshot.provinces.find((p) => p.id === c.targetProvinceId);
          if (!fromB || !destP) continue;
          const isMine = !selfFactionId || c.factionId === selfFactionId;
          if (!isMine && !c.intercepted && !c.brokenDown) continue;

          ctx.save();
          ctx.strokeStyle = c.brokenDown
            ? 'rgba(255, 69, 58, 0.92)'
            : c.intercepted
            ? 'rgba(255, 159, 67, 0.92)'
            : c.stalled
            ? 'rgba(244, 200, 77, 0.85)'
            : 'rgba(124, 224, 168, 0.78)';
          ctx.lineWidth = c.brokenDown || c.intercepted ? 1.8 : 1.3;
          ctx.setLineDash(c.brokenDown ? [2, 2] : [4, 2]);
          ctx.beginPath();
          ctx.moveTo(toMiniX(fromB.x), toMiniY(fromB.z));
          ctx.lineTo(toMiniX(c.x), toMiniY(c.z));
          ctx.lineTo(toMiniX(destP.x), toMiniY(destP.z));
          ctx.stroke();
          ctx.restore();
        }

        // Vulnerable & secured supply choke points across river bridges and mountain passes
        const chokes = getChokePoints(snapshot, selfFactionId);
        for (const cp of chokes) {
          const cx = toMiniX(cp.x);
          const cy = toMiniY(cp.z);
          ctx.save();
          ctx.translate(cx, cy);
          if (cp.status === 'contested') {
            ctx.strokeStyle = 'rgba(255, 69, 58, 0.92)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#ff453a';
            ctx.beginPath();
            ctx.moveTo(0, -3.8);
            ctx.lineTo(3.6, 3);
            ctx.lineTo(-3.6, 3);
            ctx.closePath();
            ctx.fill();
          } else if (cp.status === 'storm') {
            ctx.fillStyle = '#7ec8ff';
            ctx.strokeStyle = '#111820';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(0, -3.6);
            ctx.lineTo(3.6, 0);
            ctx.lineTo(0, 3.6);
            ctx.lineTo(-3.6, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (cp.status === 'secure') {
            ctx.fillStyle = '#7ce0a8';
            ctx.strokeStyle = '#111820';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(0, -3.6);
            ctx.lineTo(3.6, 0);
            ctx.lineTo(0, 3.6);
            ctx.lineTo(-3.6, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else {
            // Vulnerable unfortified pass / bridge
            ctx.fillStyle = 'rgba(244, 200, 77, 0.9)';
            ctx.strokeStyle = '#111820';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(0, -3.5);
            ctx.lineTo(3.3, 2.7);
            ctx.lineTo(-3.3, 2.7);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Resource nodes
      for (const n of snapshot.nodes) {
        if (n.remaining <= 0) continue;
        ctx.fillStyle = n.type === 'funds' ? '#e5b84b' : n.type === 'materials' ? '#2c5234' : '#e08b46';
        ctx.fillRect(toMiniX(n.x) - 1.4, toMiniY(n.z) - 1.4, 2.8, 2.8);
      }

      // Buildings
      for (const b of snapshot.buildings) {
        const f = snapshot.factions.find((fc) => fc.id === b.factionId);
        ctx.fillStyle = f?.colorHex ?? '#ccc';
        ctx.fillRect(toMiniX(b.x) - 2.3, toMiniY(b.z) - 2.3, 4.6, 4.6);
      }

      // Units
      for (const u of snapshot.units) {
        const f = snapshot.factions.find((fc) => fc.id === u.factionId);
        ctx.fillStyle = f?.colorHex ?? '#fff';
        ctx.beginPath();
        ctx.arc(toMiniX(u.x), toMiniY(u.z), u.type === 'hero' ? 2.6 : 1.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Active convoy truck markers (oriented chevron/rect + escort/alert halo)
      if (showSupplyOverlay) {
        for (const c of snapshot.convoys) {
          const cx = toMiniX(c.x);
          const cy = toMiniY(c.z);
          ctx.save();
          ctx.translate(cx, cy);
          if (c.brokenDown || c.intercepted) {
            ctx.strokeStyle = c.brokenDown ? '#ff453a' : '#ff9f43';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(0, 0, 5.0, 0, Math.PI * 2);
            ctx.stroke();
          } else if (c.escortCount > 0) {
            ctx.strokeStyle = 'rgba(124, 224, 168, 0.88)';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.rotate(Math.atan2(Math.sin(c.yaw), Math.cos(c.yaw)));
          ctx.fillStyle = c.brokenDown ? '#ff453a' : c.intercepted ? '#ff9f43' : '#f5f2eb';
          ctx.strokeStyle = '#111820';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(0, -3.2);
          ctx.lineTo(2.4, 2.5);
          ctx.lineTo(-2.4, 2.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7 Province Hubs
      for (const p of snapshot.provinces) {
        const own = p.ownerFactionId ? snapshot.factions.find((fc) => fc.id === p.ownerFactionId) : null;
        const px = toMiniX(p.x);
        const py = toMiniY(p.z);
        ctx.fillStyle = own?.colorHex ?? '#e7e2d6';
        ctx.strokeStyle = p.contested ? '#f4c84d' : '#111820';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Camera viewport frame
    const rx = toMiniX(cameraRect.x - cameraRect.spanX / 2);
    const ry = toMiniY(cameraRect.z - cameraRect.spanZ / 2);
    const rw = (cameraRect.spanX / (PLAYABLE_HALF_W * 2)) * W;
    const rh = (cameraRect.spanZ / (PLAYABLE_HALF_D * 2)) * H;
    ctx.strokeStyle = '#f5f2eb';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(rx, ry, rw, rh);
  }, [snapshot, selfFactionId, cameraRect, showSupplyOverlay]);

  const draggingRef = useRef(false);

  const jumpFromClientPos = (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const nz = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const wx = nx * PLAYABLE_HALF_W * 2 - PLAYABLE_HALF_W;
    const wz = nz * PLAYABLE_HALF_D * 2 - PLAYABLE_HALF_D;
    onJump(wx, wz);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    jumpFromClientPos(e.currentTarget, e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    jumpFromClientPos(e.currentTarget, e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-[#f5f2eb]/16 bg-[#111820]/94 p-1 shadow-lg">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="block cursor-crosshair touch-none rounded"
        title="Click or drag to pan camera"
      />
      <div className="mt-1 flex items-center justify-between gap-2 px-1 text-[10px] text-[#f5f2eb]/70">
        {showSupplyOverlay ? (
          <span className="flex items-center gap-2 whitespace-nowrap text-[9px]">
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7ce0a8]" />
              Secure
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#f4c84d]" />
              Choke
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ff453a]" />
              Risk
            </span>
          </span>
        ) : (
          <span>Himal · Pahad · Terai</span>
        )}
        <button
          onClick={() => setShowSupplyOverlay((v) => !v)}
          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold cursor-pointer ${
            showSupplyOverlay
              ? 'bg-[#f4c84d]/22 text-[#f4c84d]'
              : 'bg-[#f5f2eb]/10 text-[#f5f2eb]/70 hover:text-[#f5f2eb]'
          }`}
          title="Toggle supply routes, convoy markers & choke-point tracking"
        >
          Routes
        </button>
      </div>
    </div>
  );
};
