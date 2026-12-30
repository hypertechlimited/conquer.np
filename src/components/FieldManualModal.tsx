import React from 'react';
import { CloudSnow, Compass, Shield, Users, X } from 'lucide-react';

interface FieldManualModalProps {
  onClose: () => void;
  onOpenMultiplayer?: () => void;
}

export const FieldManualModal: React.FC<FieldManualModalProps> = ({
  onClose,
  onOpenMultiplayer,
}) => {
  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-[#0b1117]/76 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[#f5f2eb]/16 bg-[#111820]/96 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f5f2eb]/12 pb-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#f5f2eb]">Field Reference</h2>
            <p className="mt-0.5 text-xs text-[#f5f2eb]/62">
              Controls, terrain systems, and multiplayer rooms
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded p-1.5 text-[#f5f2eb]/75 hover:bg-[#f5f2eb]/12 hover:text-[#f5f2eb] cursor-pointer"
            title="Close (G or Esc)"
            aria-label="Close field reference"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-[#f5f2eb]/12 bg-[#f5f2eb]/4 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#f4c84d]">
              <Compass className="h-4 w-4 shrink-0" />
              <span>Campaign Loop &amp; Controls</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#f5f2eb]/80">
              Direct volunteers, orators, musicians, banner squads, and megaphone jeeps across
              Nepal&apos;s seven provinces. Gather Funds, Materials, and Goodwill (GW), construct
              stalls and stages, debate rival rallies, and hold majority control until the mandate
              timer expires.
            </p>
            <p className="mt-2.5 text-[11px] leading-snug text-[#f5f2eb]/60">
              Right-click orders · Drag-select squads · 1–9 build · F1–F4 groups · Tab cycles idle
              volunteers
            </p>
          </div>

          <div className="rounded-lg border border-[#f5f2eb]/12 bg-[#f5f2eb]/4 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#a8d8ff]">
              <CloudSnow className="h-4 w-4 shrink-0" />
              <span>Severe Weather &amp; Shelters</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#f5f2eb]/80">
              Blizzards and glacial flash floods sweep northern ridges with advance forecast
              warnings. Unsheltered rallies slow down and lose debate effectiveness. Place{' '}
              <strong className="text-[#f5f2eb]">Storm Shelters (6)</strong> near exposed hubs to
              restore morale and keep cargo convoys moving.
            </p>
          </div>

          <div className="rounded-lg border border-[#f5f2eb]/12 bg-[#f5f2eb]/4 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#7ce0a8]">
              <Shield className="h-4 w-4 shrink-0" />
              <span>Convoys, Trenches &amp; Recon</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#f5f2eb]/80">
              Nearby <strong className="text-[#f5f2eb]">Sandbag Foxholes (8)</strong> auto-link
              into trenches granting directional fire arcs and suppressive volleys.{' '}
              <strong className="text-[#f5f2eb]">Watchposts (9)</strong> sweep recon cones that tag
              rivals and extend Broadcast reach. Right-click friendly trucks to assign escorts, or
              spend Field Repair if a blizzard stalls a convoy.
            </p>
          </div>

          <div className="rounded-lg border border-[#f5f2eb]/12 bg-[#f5f2eb]/4 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#ff9388]">
              <Users className="h-4 w-4 shrink-0" />
              <span>Charters &amp; Multiplayer</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#f5f2eb]/80">
              Unlock Tier 4 Broadcast Studios in the Policy Tree (T), then propose a federal
              charter and lobby neutral provinces before the ballot closes. Multiplayer rooms
              support human rivals, AI bots, custom flags, live treaties, and synchronized
              referendums.
            </p>
            {onOpenMultiplayer && (
              <button
                onClick={() => {
                  onClose();
                  onOpenMultiplayer();
                }}
                className="mt-3 rounded-md border border-[#7ce0a8]/45 bg-[#7ce0a8]/14 px-3 py-1.5 text-xs font-semibold text-[#7ce0a8] hover:bg-[#7ce0a8]/24 cursor-pointer"
              >
                Open Multiplayer Lobby
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#f5f2eb]/10 pt-3 text-[11px] text-[#f5f2eb]/55">
          <span>WASD / Arrow Pan · Scroll Zoom · Space HQ</span>
          <span>M Overlay · C Diplomacy · T Policies · V Camera · P Pause · H Dock</span>
        </div>
      </div>
    </div>
  );
};
