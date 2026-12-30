import React from 'react';
import { Truck, Wrench } from 'lucide-react';
import { CONVOY_REPAIR_COST } from '../../game/config';
import type { CommandPayload, FactionState, MatchSnapshot } from '../../game/types';

interface ConvoyPanelProps {
  snapshot: MatchSnapshot;
  self: FactionState;
  onJumpCamera: (x: number, z: number) => void;
  onCommand: (cmd: CommandPayload) => void;
}

export const ConvoyPanel: React.FC<ConvoyPanelProps> = ({
  snapshot,
  self,
  onJumpCamera,
  onCommand,
}) => {
  const myConvoys = snapshot.convoys.filter((c) => c.factionId === self.id);
  if (myConvoys.length === 0) return null;

  const brokenConvoys = myConvoys.filter((c) => c.brokenDown);
  const interceptedConvoys = myConvoys.filter((c) => c.intercepted && !c.brokenDown);
  const canAffordRepair =
    self.resources.funds >= CONVOY_REPAIR_COST.funds &&
    self.resources.materials >= CONVOY_REPAIR_COST.materials;

  return (
    <div className="rounded-lg border border-[#f5f2eb]/16 bg-[#111820]/92 px-2.5 py-2 text-[11px] shadow-lg">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 font-semibold text-[#f5f2eb] whitespace-nowrap">
          <Truck className="h-3.5 w-3.5 text-[#f4c84d] shrink-0" />
          <span className="font-mono-num">Convoys · {myConvoys.length}</span>
        </span>
        <div className="flex items-center gap-2 text-[10px] whitespace-nowrap">
          {interceptedConvoys.length > 0 && (
            <button
              onClick={() => onJumpCamera(interceptedConvoys[0].x, interceptedConvoys[0].z)}
              className="font-semibold text-[#ff9f43] hover:underline cursor-pointer"
              title="Jump to intercepted supply convoy"
            >
              {interceptedConvoys.length} intercepted
            </button>
          )}
          {brokenConvoys.length > 0 && (
            <span className="font-semibold text-[#ff7366]">
              {brokenConvoys.length} stranded
            </span>
          )}
        </div>
      </div>

      <div className="mt-1.5 space-y-1 border-t border-[#f5f2eb]/10 pt-1.5">
        {myConvoys.slice(0, 3).map((cv) => {
          const targetName =
            snapshot.provinces.find((p) => p.id === cv.targetProvinceId)?.name ??
            cv.targetProvinceId;
          const nearestIdle = snapshot.units
            .filter(
              (u) =>
                u.factionId === self.id &&
                u.type !== 'volunteer' &&
                !u.escortConvoyId &&
                (u.state === 'idle' || u.state === 'moving')
            )
            .sort(
              (a, b) => Math.hypot(a.x - cv.x, a.z - cv.z) - Math.hypot(b.x - cv.x, b.z - cv.z)
            )[0];

          return (
            <div key={cv.id} className="flex items-center justify-between gap-2 text-[10px]">
              <button
                onClick={() => onJumpCamera(cv.x, cv.z)}
                className="min-w-0 truncate text-left text-[#f5f2eb]/82 hover:text-[#f5f2eb] hover:underline cursor-pointer"
              >
                <span>{targetName}</span>
                <span className="mx-1 text-[#f5f2eb]/35" aria-hidden="true">·</span>
                <span className="font-mono-num text-[#7ce0a8]">
                  {cv.escortCount} escort{cv.escortCount === 1 ? '' : 's'}
                </span>
                {cv.intercepted && !cv.brokenDown && (
                  <span className="ml-1 text-[#ff9f43]">· Hit</span>
                )}
              </button>
              <button
                onClick={() => {
                  if (!nearestIdle) return;
                  onCommand({
                    kind: 'order',
                    factionId: self.id,
                    unitIds: [nearestIdle.id],
                    action: 'escort',
                    x: cv.x,
                    z: cv.z,
                    targetId: cv.id,
                  });
                }}
                disabled={!nearestIdle}
                className="shrink-0 whitespace-nowrap rounded bg-[#7ce0a8]/18 px-1.5 py-0.5 text-[10px] font-medium text-[#7ce0a8] hover:bg-[#7ce0a8]/30 disabled:opacity-35 cursor-pointer"
                title="Dispatch nearest idle squad to escort this truck"
              >
                Escort
              </button>
            </div>
          );
        })}
      </div>

      {brokenConvoys.length > 0 && (
        <div className="mt-1.5 space-y-1 border-t border-[#f5f2eb]/10 pt-1.5">
          {brokenConvoys.map((cv) => (
            <div key={cv.id} className="flex items-center justify-between gap-2 text-[10px]">
              <button
                onClick={() => onJumpCamera(cv.x, cv.z)}
                className="truncate text-left text-[#ff9c86] hover:underline cursor-pointer"
              >
                Breakdown · <span className="font-mono-num">{Math.ceil(cv.breakdownRemainingSec)}s</span>
              </button>
              <button
                onClick={() =>
                  onCommand({ kind: 'convoy_repair', factionId: self.id, convoyId: cv.id })
                }
                disabled={!canAffordRepair}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded bg-[#7ce0a8]/22 px-1.5 py-0.5 text-[10px] font-medium text-[#7ce0a8] hover:bg-[#7ce0a8]/35 disabled:opacity-40 cursor-pointer"
                title={`Field repair: ${CONVOY_REPAIR_COST.funds}F · ${CONVOY_REPAIR_COST.materials}M`}
              >
                <Wrench className="h-2.5 w-2.5" />
                Repair
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
