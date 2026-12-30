import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DiplomacyModal } from './components/DiplomacyModal';
import { FieldManualModal } from './components/FieldManualModal';
import {
  GameViewport,
  type CameraMode,
  type CameraTargetRef,
  type SelectionSummary,
} from './components/GameViewport';
import { MatchHud, type ProjectedProvinceLabel, type ProjectedSpottedLabel } from './components/MatchHud';
import { PolicyTreeModal } from './components/PolicyTreeModal';
import { SummaryOverlay } from './components/SummaryOverlay';
import { TitleAndLobbies, type MenuTab } from './components/TitleAndLobbies';
import {
  applyTrophyDelta,
  loadTrophyProgress,
  type TrophyDef,
  type TrophyProgressData,
} from './game/achievements';
import { stepBots } from './game/ai';
import { gameAudio, type MusicMood } from './game/audio';
import {
  ARCHETYPE_LIST,
  BUILDABLE_TYPES,
  BUILDING_DEFS,
  CAMPAIGN_MISSIONS,
  POLICY_DEFS,
  RIVAL_BOT_NAMES,
} from './game/config';
import { BOT_FLAG_PRESETS, loadSavedFlagDesign, saveFlagDesign } from './game/flags';
import { MultiplayerClient } from './game/network';
import { applyCommand, createMatchState, stepSimulation, type CreateFactionInput } from './game/simulation';
import type {
  ArchetypeId,
  BuildingType,
  CommandPayload,
  ConstitutionalReformId,
  Difficulty,
  FlagDesign,
  HeatmapLens,
  MatchSnapshot,
  PolicyId,
  ProvinceId,
  RoomState,
} from './game/types';

const PROGRESS_STORAGE_KEY = 'ballot_peaks_completed_missions';

function loadCompletedMissions(): number[] {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [phase, setPhase] = useState<'menu' | 'playing'>('menu');
  const [menuTab, setMenuTab] = useState<MenuTab>('home');
  const [playerName, setPlayerName] = useState('You');
  const [selectedArchetype, setSelectedArchetype] = useState<ArchetypeId>('builder');
  const [flagDesign, setFlagDesign] = useState<FlagDesign>(loadSavedFlagDesign);
  const [completedMissions, setCompletedMissions] = useState<number[]>(loadCompletedMissions);

  const handleFlagDesignChange = useCallback((next: FlagDesign) => {
    setFlagDesign(next);
    saveFlagDesign(next);
  }, []);

  // Live match state
  const snapshotRef = useRef<MatchSnapshot | null>(null);
  const [uiSnapshot, setUiSnapshot] = useState<MatchSnapshot | null>(null);
  const [selfFactionId, setSelfFactionId] = useState<string>('player_0');
  const [isMultiplayer, setIsMultiplayer] = useState(false);

  // Multiplayer room state
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);

  // HUD controls
  const [selection, setSelection] = useState<SelectionSummary>({
    unitIds: [],
    buildingId: null,
    unitCounts: {},
    buildingType: null,
    hasVolunteers: false,
  });
  const [buildMode, setBuildMode] = useState<BuildingType | null>(null);
  const [speechTargetMode, setSpeechTargetMode] = useState<'s1' | 's2' | null>(null);
  const [heatmapLens, setHeatmapLens] = useState<HeatmapLens>('off');
  const [cameraMode, setCameraMode] = useState<CameraMode>('free');
  const [paused, setPaused] = useState(false);
  const [simSpeed, setSimSpeed] = useState<1 | 1.5 | 2>(1);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [diplomacyOpen, setDiplomacyOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [cmdError, setCmdError] = useState<string | null>(null);
  const cmdErrorTimerRef = useRef<number | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [musicMood, setMusicMood] = useState<MusicMood>('calm');
  const [trophyProgress, setTrophyProgress] = useState<TrophyProgressData>(loadTrophyProgress);
  const [trophyToast, setTrophyToast] = useState<TrophyDef | null>(null);
  const trophyToastTimerRef = useRef<number | null>(null);
  const [provinceLabels, setProvinceLabels] = useState<ProjectedProvinceLabel[]>([]);
  const [spottedLabels, setSpottedLabels] = useState<ProjectedSpottedLabel[]>([]);
  const [cameraRect, setCameraRect] = useState({ x: 0, z: 0, spanX: 30, spanZ: 20 });
  const cameraJumpRef = useRef<CameraTargetRef | null>(null);

  // Per-match trophy tracking refs
  const awardedMatchIdsRef = useRef<Set<string>>(new Set());
  const matchTrackRef = useRef<{
    deflectedScandal: boolean;
    pactsSigned: number;
    monsoonCaptures: number;
    prevOwnedIds: Set<string>;
  }>({ deflectedScandal: false, pactsSigned: 0, monsoonCaptures: 0, prevOwnedIds: new Set() });

  const showTrophyToast = useCallback((def: TrophyDef) => {
    setTrophyToast(def);
    gameAudio.playTrophyUnlock();
    if (trophyToastTimerRef.current) clearTimeout(trophyToastTimerRef.current);
    trophyToastTimerRef.current = window.setTimeout(() => {
      setTrophyToast(null);
      trophyToastTimerRef.current = null;
    }, 4200);
  }, []);

  const showCmdError = useCallback((msg: string) => {
    setCmdError(msg);
    if (cmdErrorTimerRef.current) clearTimeout(cmdErrorTimerRef.current);
    cmdErrorTimerRef.current = window.setTimeout(() => {
      setCmdError(null);
      cmdErrorTimerRef.current = null;
    }, 3200);
  }, []);

  const lastUiSyncRef = useRef(0);
  const simAccumRef = useRef(0);
  const lastSkirmishCfgRef = useRef<{ difficulty: Difficulty; rivalCount: number; victoryTarget: number }>({
    difficulty: 'standard',
    rivalCount: 2,
    victoryTarget: 5,
  });

  // Persist mission win (solo or joint-ticket coalition)
  useEffect(() => {
    const isWinner =
      uiSnapshot?.winnerFactionId === selfFactionId ||
      Boolean(uiSnapshot?.winnerCoalitionIds?.includes(selfFactionId));
    if (
      uiSnapshot?.phase === 'ended' &&
      uiSnapshot.mode === 'campaign' &&
      uiSnapshot.missionId &&
      isWinner
    ) {
      setCompletedMissions((prev) => {
        if (prev.includes(uiSnapshot.missionId!)) return prev;
        const next = [...prev, uiSnapshot.missionId!];
        try {
          localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore quota
        }
        return next;
      });
    }
  }, [
    uiSnapshot?.phase,
    uiSnapshot?.mode,
    uiSnapshot?.missionId,
    uiSnapshot?.winnerFactionId,
    uiSnapshot?.winnerCoalitionIds,
    selfFactionId,
  ]);

  // Start Nepali folk soundtrack on first gesture & clean up on unmount
  useEffect(() => {
    const unlock = () => {
      gameAudio.startSoundtrack();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      gameAudio.stopSoundtrack();
      if (cmdErrorTimerRef.current) clearTimeout(cmdErrorTimerRef.current);
      if (trophyToastTimerRef.current) clearTimeout(trophyToastTimerRef.current);
    };
  }, []);

  // Dynamically scale soundtrack intensity with active rally clashes, scandals & mandate pressure
  useEffect(() => {
    if (phase !== 'playing' || !uiSnapshot) {
      gameAudio.setIntensity(0.12);
      setMusicMood('calm');
      return;
    }
    const self = uiSnapshot.factions.find((f) => f.id === selfFactionId);
    const contestedCount = uiSnapshot.provinces.filter((p) => p.contested).length;
    const recentClashes = uiSnapshot.events.filter(
      (ev) => ev.type === 'megaphone' && uiSnapshot.elapsedSec - ev.createdAtSec < 4.5
    ).length;
    const recentSpeech = uiSnapshot.events.some(
      (ev) => ev.type === 'speech' && uiSnapshot.elapsedSec - ev.createdAtSec < 6.0
    );
    const intensity = Math.min(
      1,
      0.16 +
        contestedCount * 0.24 +
        Math.min(0.32, recentClashes * 0.06) +
        (recentSpeech ? 0.22 : 0) +
        (self?.activeScandal ? 0.16 : 0) +
        (uiSnapshot.majorityFactionId ? 0.24 : 0)
    );
    gameAudio.setIntensity(intensity);
    setMusicMood(gameAudio.getMusicMood());

    // Track Monsoon province captures live
    const curOwned = new Set(
      uiSnapshot.provinces.filter((p) => p.ownerFactionId === selfFactionId).map((p) => p.id)
    );
    for (const pid of curOwned) {
      if (!matchTrackRef.current.prevOwnedIds.has(pid) && uiSnapshot.weather === 'monsoon') {
        matchTrackRef.current.monsoonCaptures++;
      }
    }
    matchTrackRef.current.prevOwnedIds = curOwned;

    // Award end-of-match trophies exactly once per matchId
    if (uiSnapshot.phase === 'ended' && !awardedMatchIdsRef.current.has(uiSnapshot.matchId) && self) {
      awardedMatchIdsRef.current.add(uiSnapshot.matchId);
      const isWinner =
        uiSnapshot.winnerFactionId === selfFactionId ||
        Boolean(uiSnapshot.winnerCoalitionIds?.includes(selfFactionId));
      const inCoalitionWin =
        isWinner && Boolean(uiSnapshot.winnerCoalitionIds && uiSnapshot.winnerCoalitionIds.length > 1);
      const beatMaster =
        isWinner && uiSnapshot.factions.some((f) => f.isBot && f.difficulty === 'master');

      const campaignCount =
        isWinner && uiSnapshot.mode === 'campaign' && uiSnapshot.missionId
          ? new Set([...completedMissions, uiSnapshot.missionId]).size
          : completedMissions.length;

      setTrophyProgress((prev) => {
        const { next, newlyUnlocked } = applyTrophyDelta(
          prev,
          {
            matchesFinished: 1,
            wins: isWinner ? 1 : 0,
            landslideWins: isWinner && self.provincesHeld >= 5 ? 1 : 0,
            coalitionWins: inCoalitionWin ? 1 : 0,
            masterWins: beatMaster ? 1 : 0,
            cleanSweepWins: isWinner && !matchTrackRef.current.deflectedScandal ? 1 : 0,
            scandalsContained: self.stats.scandalsContained,
            pactsSigned: matchTrackRef.current.pactsSigned,
            policiesEnacted: self.stats.policiesEnacted,
            speechesDelivered: self.stats.speechesDelivered,
            votersPersuaded: self.stats.votersPersuaded,
            monsoonCaptures: matchTrackRef.current.monsoonCaptures,
            debatesWon: self.stats.debatesWon,
          },
          campaignCount
        );
        if (newlyUnlocked[0]) showTrophyToast(newlyUnlocked[0]);
        return next;
      });
    }
  }, [phase, uiSnapshot, selfFactionId, completedMissions, showTrophyToast]);

  // Global keyboard shortcuts (H dock, M heatmap, C diplomacy, T policies, V camera mode, P pause, Esc close all)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase !== 'playing') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH') {
        setDockCollapsed((v) => !v);
      } else if (e.code === 'KeyM') {
        setHeatmapLens((v) =>
          v === 'off'
            ? 'sentiment'
            : v === 'sentiment'
            ? 'turnout'
            : v === 'turnout'
            ? 'weather'
            : v === 'weather'
            ? 'logistics'
            : 'off'
        );
      } else if (e.code === 'KeyT') {
        setDiplomacyOpen(false);
        setPolicyOpen((v) => !v);
      } else if (e.code === 'KeyC') {
        setPolicyOpen(false);
        setDiplomacyOpen((v) => !v);
      } else if (e.code === 'KeyV') {
        setCameraMode((m) => (m === 'free' ? 'follow' : m === 'follow' ? 'director' : 'free'));
      } else if (e.code === 'KeyG') {
        setGuideOpen((v) => !v);
      } else if (e.code === 'KeyP' && !isMultiplayer) {
        setPaused((p) => !p);
      } else if (e.code === 'Escape') {
        setPolicyOpen(false);
        setDiplomacyOpen(false);
        setGuideOpen(false);
        setBuildMode(null);
        setSpeechTargetMode(null);
      } else if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        const bt = BUILDABLE_TYPES[idx];
        if (!bt) return;
        const bDef = BUILDING_DEFS[bt];
        const self = snapshotRef.current?.factions.find((f) => f.id === selfFactionId);
        if (bDef.requiresPolicy && self && !self.policies.includes(bDef.requiresPolicy)) {
          showCmdError(`Unlock "${POLICY_DEFS[bDef.requiresPolicy].label}" policy first.`);
          return;
        }
        setBuildMode((cur) => (cur === bt ? null : bt));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, isMultiplayer, selfFactionId, showCmdError]);

  // Cleanup WS client on unmount
  useEffect(() => {
    return () => {
      mpClientRef.current?.disconnect();
    };
  }, []);

  const ensureMpClient = useCallback(async () => {
    if (!mpClientRef.current) {
      mpClientRef.current = new MultiplayerClient({
        onRoomJoined: (r, selfId) => {
          setRoom(r);
          setSelfFactionId(selfId);
          setMpError(null);
          if (r.match) {
            snapshotRef.current = r.match;
            setUiSnapshot(r.match);
            setIsMultiplayer(true);
            setPhase('playing');
          }
        },
        onRoomState: (r) => {
          setRoom(r);
          if (r.phase === 'lobby') {
            setPhase((prev) => {
              if (prev === 'playing') {
                setMenuTab('multiplayer');
                return 'menu';
              }
              return prev;
            });
          }
        },
        onSnapshot: (snap, maybeRoom) => {
          snapshotRef.current = snap;
          setUiSnapshot(snap);
          setIsMultiplayer(true);
          if (maybeRoom) setRoom(maybeRoom);
          setPhase('playing');
        },
        onError: (err) => setMpError(err),
        onCmdError: (err) => showCmdError(err),
        onStatus: (c) => setWsConnected(c),
      });
    }
    await mpClientRef.current.connect();
    return mpClientRef.current;
  }, [showCmdError]);

  const handleStartSkirmish = useCallback(
    (cfg: { difficulty: Difficulty; rivalCount: number; victoryTarget: number }) => {
      lastSkirmishCfgRef.current = cfg;
      const factions: CreateFactionInput[] = [
        {
          id: 'player_0',
          name: playerName.trim() || 'You',
          archetypeId: selectedArchetype,
          colorIndex: 0,
          flagDesign,
          isHuman: true,
          isBot: false,
        },
      ];
      for (let i = 0; i < cfg.rivalCount; i++) {
        factions.push({
          id: `bot_${i + 1}`,
          name: RIVAL_BOT_NAMES[i % RIVAL_BOT_NAMES.length],
          archetypeId: ARCHETYPE_LIST[(i + 1 + ARCHETYPE_LIST.indexOf(selectedArchetype)) % ARCHETYPE_LIST.length],
          colorIndex: i + 1,
          flagDesign: BOT_FLAG_PRESETS[i % BOT_FLAG_PRESETS.length],
          isHuman: false,
          isBot: true,
          difficulty: cfg.difficulty,
        });
      }
      const match = createMatchState({
        matchId: `sk_${Date.now()}`,
        mode: 'skirmish',
        victoryTarget: cfg.victoryTarget,
        factions,
      });
      snapshotRef.current = match;
      setUiSnapshot({ ...match });
      setSelfFactionId('player_0');
      setIsMultiplayer(false);
      setBuildMode(null);
      setSpeechTargetMode(null);
      setCameraMode('free');
      setPaused(false);
      setSimSpeed(1);
      matchTrackRef.current = { deflectedScandal: false, pactsSigned: 0, monsoonCaptures: 0, prevOwnedIds: new Set() };
      gameAudio.startSoundtrack();
      setPhase('playing');
    },
    [playerName, selectedArchetype, flagDesign]
  );

  const handleStartCampaign = useCallback(
    (missionId: number) => {
      const m = CAMPAIGN_MISSIONS.find((cm) => cm.id === missionId) ?? CAMPAIGN_MISSIONS[0];
      const factions = [
        {
          id: 'player_0',
          name: playerName.trim() || 'You',
          archetypeId: m.playerStart.archetypeId,
          colorIndex: 0,
          flagDesign,
          isHuman: true,
          isBot: false,
          startX: m.playerStart.x,
          startZ: m.playerStart.z,
          initialProvince: m.preOwnedProvince,
          startingResources: m.startingResources,
        },
        ...m.rivals.map((r, i) => ({
          id: `bot_${i + 1}`,
          name: r.name,
          archetypeId: r.archetypeId,
          colorIndex: i + 1,
          flagDesign: BOT_FLAG_PRESETS[i % BOT_FLAG_PRESETS.length],
          isHuman: false,
          isBot: true,
          difficulty: r.difficulty,
          startX: r.x,
          startZ: r.z,
          initialProvince: r.initialProvince,
        })),
      ];
      const match = createMatchState({
        matchId: `camp_${m.id}_${Date.now()}`,
        mode: 'campaign',
        victoryTarget: m.victoryTarget,
        mission: m,
        factions,
      });
      snapshotRef.current = match;
      setUiSnapshot({ ...match });
      setSelfFactionId('player_0');
      setIsMultiplayer(false);
      setBuildMode(null);
      setSpeechTargetMode(null);
      setCameraMode('free');
      setPaused(false);
      setSimSpeed(1);
      matchTrackRef.current = { deflectedScandal: false, pactsSigned: 0, monsoonCaptures: 0, prevOwnedIds: new Set() };
      gameAudio.startSoundtrack();
      setPhase('playing');
    },
    [playerName, flagDesign]
  );

  const handleStepLocalSim = useCallback(
    (dt: number) => {
      if (isMultiplayer || paused || !snapshotRef.current) return;
      simAccumRef.current += dt * simSpeed;
      // Fixed 10 Hz deterministic ticks inside animation loop
      while (simAccumRef.current >= 0.1) {
        simAccumRef.current -= 0.1;
        stepSimulation(snapshotRef.current, 0.1);
        stepBots(snapshotRef.current);
      }
      const now = performance.now();
      if (now - lastUiSyncRef.current > 140) {
        lastUiSyncRef.current = now;
        setUiSnapshot({ ...snapshotRef.current });
      }
    },
    [isMultiplayer, paused, simSpeed]
  );

  const handleCommand = useCallback(
    (cmd: CommandPayload) => {
      if (cmd.kind === 'scandal' && cmd.choice === 'deflect') {
        matchTrackRef.current.deflectedScandal = true;
      }
      if (cmd.kind === 'diplomacy_respond' && cmd.accept) {
        matchTrackRef.current.pactsSigned++;
      }
      if (isMultiplayer) {
        mpClientRef.current?.sendCommand(cmd);
      } else if (snapshotRef.current) {
        const res = applyCommand(snapshotRef.current, cmd);
        if (!res.ok && res.error) {
          showCmdError(res.error);
        }
        setUiSnapshot({ ...snapshotRef.current });
      }
    },
    [isMultiplayer, showCmdError]
  );

  const handleTriggerSpeech = useCallback(
    (slot: 's1' | 's2') => {
      const snap = snapshotRef.current;
      if (!snap) return;
      const self = snap.factions.find((f) => f.id === selfFactionId);
      if (!self) return;

      // Disruptor speeches target a spot on the map; others cast instantaneously
      if (self.archetypeId === 'disruptor') {
        setBuildMode(null);
        setSpeechTargetMode((cur) => (cur === slot ? null : slot));
      } else {
        handleCommand({ kind: 'speech', factionId: selfFactionId, slot });
        gameAudio.playSpeech();
      }
    },
    [selfFactionId, handleCommand]
  );

  const handleExitToMenu = useCallback(() => {
    setPhase('menu');
    setMenuTab('home');
    setBuildMode(null);
    setSpeechTargetMode(null);
    setHeatmapLens('off');
    setPolicyOpen(false);
    setDiplomacyOpen(false);
    setCmdError(null);
    snapshotRef.current = null;
    setUiSnapshot(null);
    if (isMultiplayer) {
      mpClientRef.current?.disconnect();
      setRoom(null);
      setIsMultiplayer(false);
    }
  }, [isMultiplayer]);

  const handleRematch = useCallback(() => {
    if (isMultiplayer) {
      mpClientRef.current?.rematch();
      setPhase('menu');
      setMenuTab('multiplayer');
    } else if (uiSnapshot?.mode === 'campaign' && uiSnapshot.missionId) {
      handleStartCampaign(uiSnapshot.missionId);
    } else {
      handleStartSkirmish(lastSkirmishCfgRef.current);
    }
  }, [isMultiplayer, uiSnapshot, handleStartCampaign, handleStartSkirmish]);

  const nextMissionId =
    uiSnapshot?.mode === 'campaign' && uiSnapshot.missionId && uiSnapshot.missionId < CAMPAIGN_MISSIONS.length
      ? uiSnapshot.missionId + 1
      : undefined;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#cde0ef]">
      {/* Isolated Full-Viewport 3D Diorama */}
      <GameViewport
        mode={phase}
        snapshotRef={snapshotRef}
        selfFactionId={selfFactionId}
        buildMode={buildMode}
        speechTargetMode={speechTargetMode}
        heatmapLens={heatmapLens}
        cameraMode={cameraMode}
        paused={paused}
        cameraJumpRef={cameraJumpRef}
        onCommand={handleCommand}
        onSelectionChange={setSelection}
        onCancelModes={() => {
          setBuildMode(null);
          setSpeechTargetMode(null);
        }}
        onStepLocalSim={!isMultiplayer ? handleStepLocalSim : undefined}
        onProvinceLabels={phase === 'playing' ? setProvinceLabels : undefined}
        onSpottedLabels={phase === 'playing' ? setSpottedLabels : undefined}
        onCameraRect={phase === 'playing' ? setCameraRect : undefined}
      />

      {/* Title & Mode Lobbies */}
      {phase === 'menu' && (
        <TitleAndLobbies
          tab={menuTab}
          onTabChange={setMenuTab}
          playerName={playerName}
          onPlayerNameChange={setPlayerName}
          selectedArchetype={selectedArchetype}
          onArchetypeChange={setSelectedArchetype}
          flagDesign={flagDesign}
          onFlagDesignChange={handleFlagDesignChange}
          completedMissions={completedMissions}
          trophyProgress={trophyProgress}
          musicMuted={musicMuted}
          onToggleMusic={() => {
            const next = !musicMuted;
            gameAudio.setMusicMuted(next);
            setMusicMuted(next);
            if (!next) gameAudio.startSoundtrack();
          }}
          onOpenGuide={() => setGuideOpen(true)}
          onStartSkirmish={handleStartSkirmish}
          onStartCampaign={handleStartCampaign}
          room={room}
          selfPlayerId={selfFactionId}
          wsConnected={wsConnected}
          mpError={mpError}
          onCreateRoom={async (target) => {
            setMpError(null);
            try {
              const cli = await ensureMpClient();
              cli.createRoom(playerName.trim() || 'Host', selectedArchetype, target, flagDesign);
            } catch {
              setMpError('Unable to reach multiplayer server. Try again.');
            }
          }}
          onJoinRoom={async (code) => {
            setMpError(null);
            try {
              const cli = await ensureMpClient();
              cli.joinRoom(code, playerName.trim() || 'Challenger', selectedArchetype, flagDesign);
            } catch {
              setMpError('Unable to reach multiplayer server. Try again.');
            }
          }}
          onUpdateMpPlayer={(patch) => mpClientRef.current?.updatePlayer(patch)}
          onAddBot={() => mpClientRef.current?.addBot()}
          onRemoveBot={(botId) => mpClientRef.current?.removeBot(botId)}
          onStartMpMatch={() => mpClientRef.current?.startMatch()}
          onLeaveRoom={() => {
            mpClientRef.current?.disconnect();
            setRoom(null);
            setIsMultiplayer(false);
          }}
        />
      )}

      {/* Active Match HUD */}
      {phase === 'playing' && uiSnapshot && (
        <MatchHud
          snapshot={uiSnapshot}
          selfFactionId={selfFactionId}
          selection={selection}
          buildMode={buildMode}
          speechTargetMode={speechTargetMode}
          heatmapLens={heatmapLens}
          cameraMode={cameraMode}
          paused={paused}
          simSpeed={simSpeed}
          isMultiplayer={isMultiplayer}
          musicMuted={musicMuted}
          musicMood={musicMood}
          dockCollapsed={dockCollapsed}
          muted={muted}
          trophyToast={trophyToast}
          cameraRect={cameraRect}
          provinceLabels={provinceLabels}
          spottedLabels={spottedLabels}
          onToggleDock={() => setDockCollapsed((v) => !v)}
          onToggleMute={() => {
            const next = !muted;
            gameAudio.setMuted(next);
            setMuted(next);
          }}
          onToggleMusic={() => {
            const next = !musicMuted;
            gameAudio.setMusicMuted(next);
            setMusicMuted(next);
            if (!next) gameAudio.startSoundtrack();
          }}
          onCycleCameraMode={() =>
            setCameraMode((m) => (m === 'free' ? 'follow' : m === 'follow' ? 'director' : 'free'))
          }
          onTogglePause={() => setPaused((p) => !p)}
          onCycleSpeed={() => setSimSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
          onLeave={handleExitToMenu}
          onSetBuildMode={(bt) => {
            setSpeechTargetMode(null);
            setBuildMode(bt);
          }}
          onSetHeatmapLens={setHeatmapLens}
          onOpenPolicyTree={() => {
            setDiplomacyOpen(false);
            setPolicyOpen(true);
          }}
          onOpenDiplomacy={() => {
            setPolicyOpen(false);
            setDiplomacyOpen(true);
          }}
          onOpenGuide={() => setGuideOpen(true)}
          onTriggerSpeech={handleTriggerSpeech}
          onCommand={handleCommand}
          cmdError={cmdError}
          onJumpCamera={(x, z) => {
            cameraJumpRef.current = { x, z };
          }}
        />
      )}

      {/* Policy Tree & Ideology Tech Modal */}
      {phase === 'playing' &&
        policyOpen &&
        uiSnapshot &&
        (() => {
          const selfFac = uiSnapshot.factions.find((f) => f.id === selfFactionId);
          return selfFac ? (
            <PolicyTreeModal
              faction={selfFac}
              activeReferendum={uiSnapshot.activeReferendum}
              provinces={uiSnapshot.provinces}
              factions={uiSnapshot.factions}
              onSelectPolicy={(policyId: PolicyId) => {
                handleCommand({ kind: 'policy', factionId: selfFactionId, policyId });
                gameAudio.playBuild();
              }}
              onSelectReform={(reformId: ConstitutionalReformId) => {
                handleCommand({ kind: 'constitutional_reform', factionId: selfFactionId, reformId });
                gameAudio.playReferendumVote();
              }}
              onLobbyProvince={(provinceId: ProvinceId, stance: 'yes' | 'no') => {
                handleCommand({ kind: 'referendum_lobby', factionId: selfFactionId, provinceId, stance });
              }}
              onClose={() => setPolicyOpen(false)}
            />
          ) : null;
        })()}

      {/* Coalition & Treaty Diplomacy Modal */}
      {phase === 'playing' && diplomacyOpen && uiSnapshot && (
        <DiplomacyModal
          snapshot={uiSnapshot}
          selfFactionId={selfFactionId}
          onCommand={handleCommand}
          onClose={() => setDiplomacyOpen(false)}
        />
      )}

      {/* Field Manual & Multiplayer Guide Modal */}
      {guideOpen && (
        <FieldManualModal
          onClose={() => setGuideOpen(false)}
          onOpenMultiplayer={
            phase === 'menu'
              ? () => {
                  setMenuTab('multiplayer');
                }
              : undefined
          }
        />
      )}

      {/* Match Ended Summary */}
      {phase === 'playing' && uiSnapshot?.phase === 'ended' && (
        <SummaryOverlay
          snapshot={uiSnapshot}
          selfFactionId={selfFactionId}
          onRematch={handleRematch}
          onNextMission={nextMissionId ? () => handleStartCampaign(nextMissionId) : undefined}
          onExitMenu={handleExitToMenu}
        />
      )}
    </div>
  );
}
