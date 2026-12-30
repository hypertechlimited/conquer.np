import {
  ARCHETYPES,
  BUILDING_DEFS,
  BUNKER_TIER_COSTS,
  CONSTITUTIONAL_REFORM_DEFS,
  CONVOY_REPAIR_COST,
  POLICY_DEFS,
  POLICY_LIST,
  RALLY_BOOST_COST_GOODWILL,
  REFERENDUM_LOBBY_COST,
  UNIT_DEFS,
} from './config';
import { applyCommand, areTreatyAllied, getBroadcastSurgeCost } from './simulation';
import type { BuildingType, ConstitutionalReformId, Difficulty, MatchSnapshot, UnitType } from './types';

function dist(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

const THINK_INTERVAL_SEC: Record<Difficulty, number> = {
  calm: 3.4,
  standard: 2.0,
  fierce: 1.2,
  master: 0.8,
};

export function stepBots(state: MatchSnapshot): void {
  if (state.phase !== 'active') return;

  for (const faction of state.factions) {
    if (!faction.isBot || faction.defeated) continue;
    const diff: Difficulty = faction.difficulty ?? 'standard';
    const intervalTicks = Math.max(6, Math.round(THINK_INTERVAL_SEC[diff] * 10));
    const offset = faction.id.charCodeAt(faction.id.length - 1) % intervalTicks;
    if (state.tick % intervalTicks !== offset) continue;

    const myUnits = state.units.filter((u) => u.factionId === faction.id);
    const myBldgs = state.buildings.filter((b) => b.factionId === faction.id);
    const hq = myBldgs.find((b) => b.type === 'hq' && b.progress >= 1);
    if (!hq) continue;

    const volunteers = myUnits.filter((u) => u.type === 'volunteer' && u.state !== 'retreating');
    const fighters = myUnits.filter((u) => u.type !== 'volunteer' && u.state !== 'retreating');

    // 0. Handle active investigative scandals
    if (faction.activeScandal) {
      const sc = faction.activeScandal;
      if (diff !== 'calm' && faction.resources.funds >= sc.costFunds + 40) {
        applyCommand(state, { kind: 'scandal', factionId: faction.id, scandalId: sc.id, choice: 'funds' });
      } else if (diff !== 'calm' && faction.resources.goodwill >= sc.costGoodwill) {
        applyCommand(state, { kind: 'scandal', factionId: faction.id, scandalId: sc.id, choice: 'apology' });
      } else if (diff === 'calm' && state.elapsedSec >= sc.expiresAtSec - 8) {
        applyCommand(state, { kind: 'scandal', factionId: faction.id, scandalId: sc.id, choice: 'deflect' });
      }
    }

    // 0b. Evaluate incoming diplomatic proposals
    const incomingProps = state.proposals.filter((pr) => pr.toFactionId === faction.id);
    const maxRivalProvs = Math.max(
      0,
      ...state.factions.filter((f) => !f.defeated && f.id !== faction.id).map((f) => f.provincesHeld)
    );
    for (const pr of incomingProps) {
      const sender = state.factions.find((f) => f.id === pr.fromFactionId && !f.defeated);
      if (!sender) continue;
      const trust = faction.trustMap[sender.id] ?? 0;
      let accept = false;
      if (pr.type === 'nap') {
        accept = trust >= -10 || faction.provincesHeld <= sender.provincesHeld;
      } else {
        // Coalition: refuse if already near solo victory, welcome against runaway leader
        accept =
          faction.provincesHeld < state.victoryTarget - 1 &&
          (maxRivalProvs >= Math.max(2, state.victoryTarget - 2) || trust >= 20);
      }
      applyCommand(state, {
        kind: 'diplomacy_respond',
        factionId: faction.id,
        proposalId: pr.id,
        accept,
      });
    }

    // 0c. Occasionally propose a NAP or Coalition against a runaway leader
    if (diff !== 'calm' && state.tick % 180 === offset && faction.provincesHeld < maxRivalProvs - 1) {
      const candidate = state.factions.find(
        (f) =>
          !f.defeated &&
          f.id !== faction.id &&
          f.provincesHeld < maxRivalProvs &&
          !areTreatyAllied(state, faction.id, f.id) &&
          !state.proposals.some((pr) => pr.fromFactionId === faction.id && pr.toFactionId === f.id)
      );
      if (candidate) {
        applyCommand(state, {
          kind: 'diplomacy_propose',
          factionId: faction.id,
          targetFactionId: candidate.id,
          treatyType: maxRivalProvs >= state.victoryTarget - 1 ? 'coalition' : 'nap',
        });
      }
    }

    // 1. Keep idle volunteers busy gathering what we need most
    const idleVols = volunteers.filter((u) => u.state === 'idle');
    for (const v of idleVols) {
      const wantType =
        faction.resources.materials < 150
          ? 'materials'
          : faction.resources.funds < 160
          ? 'funds'
          : 'goodwill';
      const node = state.nodes
        .filter((n) => n.type === wantType && n.remaining > 0)
        .sort((a, b) => dist(v.x, v.z, a.x, a.z) - dist(v.x, v.z, b.x, b.z))[0];
      if (node) {
        applyCommand(state, {
          kind: 'order',
          factionId: faction.id,
          unitIds: [v.id],
          action: 'gather',
          x: node.x,
          z: node.z,
          targetId: node.id,
        });
      }
    }

    // 2. Build progression: Tea Stall -> Rally Stage -> Print Press -> Broadcast Tower
    const countType = (t: BuildingType) => myBldgs.filter((b) => b.type === t).length;
    const tryBuild = (type: BuildingType, ox: number, oz: number) => {
      const def = BUILDING_DEFS[type];
      if (
        faction.resources.funds >= def.cost.funds &&
        faction.resources.materials >= def.cost.materials &&
        faction.resources.goodwill >= def.cost.goodwill
      ) {
        applyCommand(state, {
          kind: 'build',
          factionId: faction.id,
          buildingType: type,
          x: hq.x + ox,
          z: hq.z + oz,
          builderIds: volunteers.slice(0, 1).map((u) => u.id),
        });
      }
    };

    const dirX = hq.x < 0 ? 1 : -1;
    const dirZ = hq.z > 0 ? -1 : 1;

    if (countType('tea_stall') < 1) {
      tryBuild('tea_stall', dirX * 7.2, -dirZ * 5.2);
    } else if (countType('rally_stage') < 1) {
      tryBuild('rally_stage', dirX * 8.0, dirZ * 4.8);
    } else if (countType('tea_stall') < 2 && faction.supplyUsed >= faction.supplyMax - 3) {
      tryBuild('tea_stall', -dirX * 6.8, dirZ * 5.5);
    } else if (countType('print_press') < 1 && diff !== 'calm') {
      tryBuild('print_press', dirX * 2.5, dirZ * 8.2);
    } else if (countType('broadcast_tower') < 1 && (diff === 'fierce' || diff === 'master')) {
      tryBuild('broadcast_tower', dirX * 11.2, dirZ * 1.5);
    } else if (countType('storm_shelter') < 1 && (state.weatherForecast || state.weather === 'blizzard' || state.weather === 'flash_flood')) {
      tryBuild('storm_shelter', dirX * 4.5, -dirZ * 6.5);
    } else if (countType('tv_studio') < 1 && faction.policies.includes('national_broadcast_studio') && diff !== 'calm') {
      tryBuild('tv_studio', -dirX * 8.2, -dirZ * 5.8);
    } else if (countType('sandbag_ring') < 1 && diff !== 'calm') {
      tryBuild('sandbag_ring', dirX * 10.6, dirZ * 3.8);
    } else if (countType('sandbag_ring') === 1 && (diff === 'fierce' || diff === 'master')) {
      const firstRing = myBldgs.find((b) => b.type === 'sandbag_ring' && b.progress >= 1);
      if (firstRing) {
        const def = BUILDING_DEFS.sandbag_ring;
        if (
          faction.resources.funds >= def.cost.funds &&
          faction.resources.materials >= def.cost.materials &&
          faction.resources.goodwill >= def.cost.goodwill
        ) {
          applyCommand(state, {
            kind: 'build',
            factionId: faction.id,
            buildingType: 'sandbag_ring',
            x: firstRing.x + dirX * 2.5,
            z: firstRing.z - dirZ * 9.5,
            builderIds: volunteers.slice(0, 1).map((u) => u.id),
          });
        }
      }
    } else if (countType('watch_post') < 1 && (diff === 'fierce' || diff === 'master')) {
      tryBuild('watch_post', dirX * 12.2, -dirZ * 1.6);
    } else if (countType('rally_stage') < 2 && diff === 'master') {
      tryBuild('rally_stage', -dirX * 7.5, -dirZ * 4.5);
    }

    // 2a. Fortify completed Foxholes & Watchposts to Tier 2 / Tier 3 when economy allows
    if (diff !== 'calm') {
      const maxTier = diff === 'standard' ? 2 : 3;
      const upgradable = myBldgs.find(
        (b) =>
          (b.type === 'sandbag_ring' || b.type === 'watch_post') &&
          b.progress >= 1 &&
          !b.tierUpgradeInProgress &&
          b.tier < maxTier
      );
      if (upgradable) {
        const nextTier = (upgradable.tier + 1) as 2 | 3;
        const cost = BUNKER_TIER_COSTS[nextTier];
        if (
          faction.resources.funds >= cost.funds + 40 &&
          faction.resources.materials >= cost.materials + 35 &&
          faction.resources.goodwill >= cost.goodwill + 15
        ) {
          applyCommand(state, {
            kind: 'fortify',
            factionId: faction.id,
            buildingId: upgradable.id,
          });
        }
      }
    }

    // 2b. Fire nationwide Radio & TV Broadcast Surge when studio built & holding provinces
    if (
      myBldgs.some((b) => b.type === 'tv_studio' && b.progress >= 1) &&
      faction.broadcastSurgeCooldown <= 0 &&
      faction.provincesHeld >= 1 &&
      faction.resources.goodwill >= getBroadcastSurgeCost(faction) + 15
    ) {
      applyCommand(state, { kind: 'broadcast_surge', factionId: faction.id });
    }

    // 3. Policy Tree Research (standard, fierce & master AI actively unlock policies!)
    if (!faction.policyInProgress && diff !== 'calm') {
      const nextPolicy = POLICY_LIST.find((pid) => {
        if (faction.policies.includes(pid)) return false;
        const p = POLICY_DEFS[pid];
        if (p.requires && !faction.policies.includes(p.requires)) return false;
        return (
          faction.resources.funds >= p.cost.funds &&
          faction.resources.materials >= p.cost.materials &&
          faction.resources.goodwill >= p.cost.goodwill
        );
      });
      if (nextPolicy) {
        applyCommand(state, { kind: 'policy', factionId: faction.id, policyId: nextPolicy });
      }
    }

    // 3b. Constitutional Reform Charter referendum (mutually exclusive)
    if (
      !faction.constitutionalReform &&
      !faction.reformInProgress &&
      !state.activeReferendum &&
      faction.referendumCooldownSec <= 0 &&
      diff !== 'calm' &&
      state.tick > 450
    ) {
      const preferred: ConstitutionalReformId =
        faction.archetypeId === 'reformer'
          ? 'proportional_rep'
          : faction.archetypeId === 'disruptor'
          ? 'executive_mandate'
          : 'federal_restructuring';
      const rDef = CONSTITUTIONAL_REFORM_DEFS[preferred];
      if (
        faction.resources.funds >= rDef.cost.funds + 40 &&
        faction.resources.materials >= rDef.cost.materials + 30 &&
        faction.resources.goodwill >= rDef.cost.goodwill + 25
      ) {
        applyCommand(state, { kind: 'constitutional_reform', factionId: faction.id, reformId: preferred });
      }
    }

    // 3c. Lobby neutral/swing provinces during an active Constitutional Referendum
    if (
      state.activeReferendum &&
      diff !== 'calm' &&
      faction.resources.funds >= REFERENDUM_LOBBY_COST.funds + 25 &&
      faction.resources.goodwill >= REFERENDUM_LOBBY_COST.goodwill + 15
    ) {
      const ref = state.activeReferendum;
      const isSponsor = ref.sponsorFactionId === faction.id;
      const targetProv = state.provinces.find((p) => {
        const vote = ref.votes[p.id];
        if (isSponsor) return vote === 'undecided' && !p.ownerFactionId;
        return vote === 'undecided' && p.ownerFactionId !== ref.sponsorFactionId;
      });
      if (targetProv) {
        applyCommand(state, {
          kind: 'referendum_lobby',
          factionId: faction.id,
          provinceId: targetProv.id,
          stance: isSponsor ? 'yes' : 'no',
        });
      }
    }

    // 3d. Field repair stranded supply convoy trucks broken down in blizzards
    if (
      faction.resources.funds >= CONVOY_REPAIR_COST.funds + 20 &&
      faction.resources.materials >= CONVOY_REPAIR_COST.materials + 20
    ) {
      const broken = state.convoys.find((c) => c.factionId === faction.id && c.brokenDown);
      if (broken) {
        applyCommand(state, { kind: 'convoy_repair', factionId: faction.id, convoyId: broken.id });
      }
    }

    // 3e. Dispatch 1-2 idle combat units to escort intercepted supply convoys
    if (diff !== 'calm') {
      const interceptedCv = state.convoys.find(
        (c) => c.factionId === faction.id && c.intercepted && c.escortCount < 2
      );
      if (interceptedCv) {
        const escorts = fighters.filter((u) => u.state === 'idle' && !u.escortConvoyId).slice(0, 2);
        if (escorts.length > 0) {
          applyCommand(state, {
            kind: 'order',
            factionId: faction.id,
            unitIds: escorts.map((u) => u.id),
            action: 'escort',
            x: interceptedCv.x,
            z: interceptedCv.z,
            targetId: interceptedCv.id,
          });
        }
      }
    }

    // 4. Train volunteers & balanced campaign squad
    const wantVols = diff === 'calm' ? 3 : diff === 'standard' ? 4 : diff === 'fierce' ? 5 : 6;
    if (volunteers.length < wantVols && hq.trainQueue.length < 2) {
      applyCommand(state, { kind: 'train', factionId: faction.id, buildingId: hq.id, unitType: 'volunteer' });
    }

    const stages = myBldgs.filter((b) => b.type === 'rally_stage' && b.progress >= 1);
    for (const stage of stages) {
      if (stage.trainQueue.length < (diff === 'master' ? 3 : 2)) {
        const pool: UnitType[] =
          diff === 'master'
            ? ['orator', 'banner', 'musician', 'orator', 'banner']
            : ['orator', 'banner', 'orator', 'musician'];
        const pick = pool[Math.floor((state.tick / 10 + fighters.length) % pool.length)];
        if (faction.resources.funds >= UNIT_DEFS[pick].cost.funds) {
          applyCommand(state, { kind: 'train', factionId: faction.id, buildingId: stage.id, unitType: pick });
        }
      }
    }

    const press = myBldgs.find((b) => b.type === 'print_press' && b.progress >= 1);
    if (press && press.trainQueue.length === 0 && diff !== 'calm') {
      applyCommand(state, { kind: 'train', factionId: faction.id, buildingId: press.id, unitType: 'jeep' });
    }

    // 5. Defend threatened hubs first, then contest high-seat provinces
    const idleFighters = fighters.filter((u) => u.state === 'idle');
    const squadTargetCount = diff === 'calm' ? 2 : diff === 'master' ? 2 : 3;

    const threatened = state.provinces.find(
      (p) => p.ownerFactionId === faction.id && (p.contested || p.loyalty < 78)
    );
    if (threatened && (diff === 'fierce' || diff === 'master')) {
      if (faction.rallyBoostCooldown <= 0 && faction.resources.goodwill >= RALLY_BOOST_COST_GOODWILL) {
        applyCommand(state, { kind: 'rally_boost', factionId: faction.id, provinceId: threatened.id });
      }
      if (idleFighters.length >= 2) {
        applyCommand(state, {
          kind: 'order',
          factionId: faction.id,
          unitIds: idleFighters.map((u) => u.id),
          action: 'move',
          x: threatened.x,
          z: threatened.z,
        });
        continue;
      }
    }

    if (idleFighters.length >= squadTargetCount) {
      const candidates = state.provinces
        .filter(
          (p) =>
            p.ownerFactionId !== faction.id &&
            !(p.ownerFactionId && areTreatyAllied(state, faction.id, p.ownerFactionId))
        )
        .sort((a, b) => {
          const da = dist(hq.x, hq.z, a.x, a.z) + (a.ownerFactionId ? 14 : 0) - (diff === 'master' ? a.seatsValue * 0.14 : 0);
          const db = dist(hq.x, hq.z, b.x, b.z) + (b.ownerFactionId ? 14 : 0) - (diff === 'master' ? b.seatsValue * 0.14 : 0);
          return da - db;
        });

      // Master AI splits large idle forces to attack two provinces at once
      if (diff === 'master' && idleFighters.length >= 6 && candidates.length >= 2) {
        const half = Math.floor(idleFighters.length / 2);
        applyCommand(state, {
          kind: 'order',
          factionId: faction.id,
          unitIds: idleFighters.slice(0, half).map((u) => u.id),
          action: 'move',
          x: candidates[0].x,
          z: candidates[0].z,
        });
        applyCommand(state, {
          kind: 'order',
          factionId: faction.id,
          unitIds: idleFighters.slice(half).map((u) => u.id),
          action: 'move',
          x: candidates[1].x,
          z: candidates[1].z,
        });
      } else if (candidates[0]) {
        applyCommand(state, {
          kind: 'order',
          factionId: faction.id,
          unitIds: idleFighters.map((u) => u.id),
          action: 'move',
          x: candidates[0].x,
          z: candidates[0].z,
        });
      }
    }

    // 6. Trigger archetype signature speeches during active clash
    const arch = ARCHETYPES[faction.archetypeId];
    if (
      faction.speechCooldowns.s1 <= 0 &&
      faction.resources.goodwill >= arch.speech1.costGoodwill + 12 &&
      state.elapsedSec > 16
    ) {
      const contested = state.provinces.find((p) => p.contested || p.ownerFactionId !== faction.id);
      if (contested) {
        applyCommand(state, {
          kind: 'speech',
          factionId: faction.id,
          slot: 's1',
          x: contested.x,
          z: contested.z,
        });
      }
    }
  }
}
