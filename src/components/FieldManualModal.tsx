import React from 'react';
import { X, Users, Compass, CloudSnow, Radio, Landmark, Truck, Sparkles, Shield } from 'lucide-react';

interface FieldManualModalProps {
  onClose: () => void;
  onOpenMultiplayer?: () => void;
}

export const FieldManualModal: React.FC<FieldManualModalProps> = ({
  onClose,
  onOpenMultiplayer,
}) => {
  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-[#0b1117]/74 p-4">
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-[#f5f2eb]/18 bg-[#111820]/96 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f5f2eb]/12 pb-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#f5f2eb]">
              Field Manual &amp; Multiplayer Guide
            </h2>
            <p className="mt-0.5 text-xs text-[#f5f2eb]/65">
              How Ballot of the Peaks works · Play with friends · What to build next
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded p-1.5 text-[#f5f2eb]/75 hover:bg-[#f5f2eb]/12 hover:text-[#f5f2eb] cursor-pointer"
            title="Close (G or Esc)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-[#f5f2eb]/14 bg-[#f5f2eb]/4 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#f4c84d]">
              <Compass className="h-4 w-4" />
              <span>Core Gameplay Loop</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#f5f2eb]/80">
              Command volunteers, orators, musicians, banner squads, and megaphone jeeps across a 3D map of Nepal&apos;s 7 federal provinces. Gather Funds, Materials, and Influence (GW), construct Tea Stalls, Rally Stages, Print Presses, and Broadcast Towers, then debate rival rallies to win majority provincial control and hold it until the mandate timer finishes.
            </p>
          </div>

          <div className="rounded-lg border border-[#7ce0a8]/30 bg-[#7ce0a8]/8 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#7ce0a8]">
              <Users className="h-4 w-4" />
              <span>Can You Play With Other Players?</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#f5f2eb]/82">
              Yes! Open the <strong className="text-[#f5f2eb]">Multiplayer</strong> tab on the main menu to create a live room code and share it with friends. Rooms support human players mixed with AI bots, custom party flags, archetypes, real-time diplomacy, shared Constitutional Referendums, and server-authoritative sync.
            </p>
            {onOpenMultiplayer && (
              <button
                onClick={() => {
                  onClose();
                  onOpenMultiplayer();
                }}
                className="mt-3 rounded border border-[#7ce0a8]/60 bg-[#7ce0a8]/20 px-3 py-1.5 text-xs font-semibold text-[#7ce0a8] hover:bg-[#7ce0a8]/30 cursor-pointer"
              >
                Open Multiplayer Lobby
              </button>
            )}
          </div>

          <div className="rounded-lg border border-[#f5f2eb]/14 bg-[#f5f2eb]/4 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#a8d8ff]">
              <CloudSnow className="h-4 w-4" />
              <span>Severe Himalayan Weather &amp; Shelters</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#f5f2eb]/80">
              Advance forecasts warn before Heavy Blizzards or Glacial Flash Floods strike northern mountain provinces. Unsheltered rallies halt and lose up to 55% debate effectiveness. Build <strong className="text-[#f5f2eb]">Storm Shelters (6)</strong> near high ridges to protect units, heal morale, and keep supply convoys moving safely.
            </p>
          </div>

          <div className="rounded-lg border border-[#f5f2eb]/14 bg-[#f5f2eb]/4 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#e8a35a]">
              <Truck className="h-4 w-4" />
              <span>Supply Convoys &amp; Blizzard Breakdowns</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#f5f2eb]/80">
              Automated cargo trucks drive from your HQ or Print Press to held provinces, delivering bonus resources and loyalty. Crossing an unsheltered <strong className="text-[#f5f2eb]">Blizzard zone</strong> risks engine breakdowns — blinking red trucks smoke until auto-repaired or rescued immediately with <strong className="text-[#f5f2eb]">Field Repair</strong> in the Logistics strip.
            </p>
          </div>

          <div className="rounded-lg border border-[#f5f2eb]/14 bg-[#f5f2eb]/4 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#ff8773]">
              <Radio className="h-4 w-4" />
              <span>Radio &amp; TV Broadcast Studio</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#f5f2eb]/80">
              Unlock Tier 4 <strong className="text-[#f5f2eb]">National Broadcast Studio</strong> in the Policy Tree (T) and build the studio (7). Spend Influence (GW) on the <strong className="text-[#f5f2eb]">Broadcast</strong> command to surge voter turnout, sentiment, and loyalty across every province you control simultaneously.
            </p>
          </div>

          <div className="rounded-lg border border-[#f5f2eb]/14 bg-[#f5f2eb]/4 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#f4c84d]">
              <Landmark className="h-4 w-4" />
              <span>Constitutional Reform Referendums</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#f5f2eb]/80">
              In the Policy Tree (T), call a referendum for one of three mutually exclusive federal charters. While voting is live, race to <strong className="text-[#f5f2eb]">Lobby Neutral Provinces</strong> to endorse YES (or spend to block a rival&apos;s charter with NO) before the ballot closes.
            </p>
          </div>

          <div className="rounded-lg border border-[#7ce0a8]/26 bg-[#7ce0a8]/6 p-4 md:col-span-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#7ce0a8]">
              <Shield className="h-4 w-4" />
              <span>Frontline Logistics, Cover &amp; Intel Tactics</span>
            </div>
            <div className="mt-2 grid gap-2 text-xs leading-relaxed text-[#f5f2eb]/80 sm:grid-cols-2">
              <div>
                <strong className="text-[#f5f2eb]">Linked Trenches, Fire Arcs &amp; Volleys (8):</strong> Build Sandbag Foxholes near each other to auto-link duckboard trench cover lines. Garrisoned units project a <strong className="text-[#f5f2eb]">directional fire arc</strong> (+32% punch). Pair 2+ allies in a linked trench for <strong className="text-[#f5f2eb]">automatic suppressive volleys</strong> (faster fire &amp; extra pinning).
              </div>
              <div>
                <strong className="text-[#f5f2eb]">Watchpost Recon Cones (9):</strong> Reveal wide intel rings and sweeping radar cones that tag rival squads across the bright Himalayan map, extend nearby Broadcast Tower reach by 30%, and calm suppressed allies.
              </div>
              <div>
                <strong className="text-[#f5f2eb]">Secured Bridges &amp; Choke Points:</strong> Toggle <strong className="text-[#f5f2eb]">Routes</strong> under the minimap to track active convoy trucks and vulnerable bridge/mountain pass choke points. Fortifying a bridge grants friendly convoys a <strong className="text-[#f5f2eb]">+25% express boost</strong>.
              </div>
              <div>
                <strong className="text-[#f5f2eb]">Convoy Escorts &amp; Interdiction:</strong> Right-click a friendly supply truck (or click <strong className="text-[#f5f2eb]">Escort</strong> in the Logistics strip) to assign combat squads. Escorts speed trucks up, fight off interceptors, and mitigate breakdowns. Toggle <strong className="text-[#f5f2eb]">Logistics (M)</strong> to inspect live supply lines.
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-[#f5f2eb]/14 bg-[#f5f2eb]/3 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#6cb8ff]">
            <Sparkles className="h-4 w-4" />
            <span>What&apos;s New &amp; Next Upgrades</span>
          </div>
          <div className="mt-2 grid gap-3 text-xs text-[#f5f2eb]/78 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="font-semibold text-[#f4c84d]">Live Frontline Systems</div>
              <div>· Auto-linked trenches between nearby Sandbag Foxholes</div>
              <div>· Rotating Watchpost recon cones &amp; spotted rival tags</div>
              <div>· Escortable supply convoys with intercept mitigation</div>
              <div>· Tier 1 → Tier 3 Bunker fortifications with live build bars</div>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-[#7ce0a8]">Enhanced Graphics &amp; Hardening</div>
              <div>· Articulated unit walk, rally-wave, drum &amp; crouch animations</div>
              <div>· Procedural PBR normal/roughness maps &amp; slope cliff blending</div>
              <div>· Swaying prayer flags, alpine grass tufts &amp; night lantern pools</div>
              <div>· Next ideas: provincial factory queues &amp; animated river foam</div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#f5f2eb]/12 pt-3 text-[11px] text-[#f5f2eb]/60">
          <span>Controls: WASD Pan · Right-Click Move/Debate · Drag Box Select · 1–9 Build</span>
          <span>M Heatmap/Logistics · C Diplomacy · T Policies · V Camera · P Pause · G Guide</span>
        </div>
      </div>
    </div>
  );
};
