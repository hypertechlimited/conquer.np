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
import {
  loadSavedMpServerUrl,
  MultiplayerClient,
  saveMpServerUrl,
} from './game/network';
import { applyCommand, createMatchState, stepSimulation, type CreateFactionInput } from './game/simulation';
import {
  clearSavedSoloMatch,
  loadAudioPrefs,
  loadCompletedMissions,
  loadSavedSoloMatch,
  saveAudioPrefs,
  saveCompletedMissions,
  saveSoloMatch,
  type SavedSoloMatch,
} from './game/storage';
import { voiceBarks, type VoiceBarkEvent } from './game/voice';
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
  WeatherType,
} from './game/types';

export type StartingWeatherOption = 'dynamic' | 'clear' | 'monsoon' | 'blizzard';
export type { SavedSoloMatch };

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
  const [customServerUrl, setCustomServerUrl] = useState<string>(loadSavedMpServerUrl);
  const [touchOrderMode, setTouchOrderMode] = useState<'select' | 'order'>('select');

  const handleCustomServerUrlChange = useCallback((url: string) => {
    setCustomServerUrl(url);
    saveMpServerUrl(url);
    setMpError(null);
    mpClientRef.current?.disconnect();
    setWsConnected(false);
  }, []);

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
  const [muted, setMuted] = useState(() => loadAudioPrefs().muted);
  const [musicMuted, setMusicMuted] = useState(() => loadAudioPrefs().musicMuted);
  const [voiceMuted, setVoiceMuted] = useState(() => loadAudioPrefs().voiceMuted);
  const [voiceCaption, setVoiceCaption] = useState<VoiceBarkEvent | null>(null);
  const voiceCaptionTimerRef = useRef<number | null>(null);
  const [musicMood, setMusicMood] = useState<MusicMood>('calm');
  const [savedMatch, setSavedMatch] = useState<SavedSoloMatch | null>(loadSavedSoloMatch);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const saveNoticeTimerRef = useRef<number | null>(null);
  const [controlGroups, setControlGroups] = useState<Record<number, string[]>>({});
  const controlGroupsRef = useRef<Record<number, string[]>>({});
  controlGroupsRef.current = controlGroups;
  const idleCycleRef = useRef(0);
  const [trophyProgress, setTrophyProgress] = useState<TrophyProgressData>(loadTrophyProgress);
  const [trophyToast, setTrophyToast] = useState<TrophyDef | null>(null);
  const trophyToastTimerRef = useRef<number | null>(null);
  const [provinceLabels, setProvinceLabels] = useState<ProjectedProvinceLabel[]>([]);
  const [spottedLabels, setSpottedLabels] = useState<ProjectedSpottedLabel[]>([]);
  const [cameraRect, setCameraRect] = useState({ x: 0, z: 0, spanX: 30, spanZ: 20 });
  const cameraJumpRef = useRef<CameraTargetRef | null>(null);
  const selectRequestRef = useRef<{ unitIds: string[]; jump?: boolean } | null>(null);
  const selectionRef = useRef<SelectionSummary>(selection);
  selectionRef.current = selection;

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
  const lastSkirmishCfgRef = useRef<{
    difficulty: Difficulty;
    rivalCount: number;
    victoryTarget: number;
    startingWeather: StartingWeatherOption;
  }>({
    difficulty: 'standard',
    rivalCount: 2,
    victoryTarget: 5,
    startingWeather: 'dynamic',
  });

  // Subscribe to voice bark events for live subtitle captions
  useEffect(() => {
    return voiceBarks.subscribe((ev) => {
      setVoiceCaption(ev);
      if (voiceCaptionTimerRef.current) clearTimeout(voiceCaptionTimerRef.current);
      voiceCaptionTimerRef.current = window.setTimeout(() => {
        setVoiceCaption((cur) => (cur?.id === ev.id ? null : cur));
        voiceCaptionTimerRef.current = null;
      }, 4200);
    });
  }, []);

  // Persist mission win (solo or joint-ticket coalition)
  useEffect(() => {
    const isWinner =
      uiSnapshot?.winnerFactionId === selfFactionId ||
      Boolean(uiSnapshot?.winnerCoalitionIds?.includes(selfFactionId));
    if (
      uiSnapshot?.phase === 'ended' &&
      !isMultiplayer &&
      savedMatch &&
      savedMatch.snapshot.matchId === uiSnapshot.matchId
    ) {
      clearSavedSoloMatch();
      setSavedMatch(null);
    }

    if (
      uiSnapshot?.phase === 'ended' &&
      uiSnapshot.mode === 'campaign' &&
      uiSnapshot.missionId &&
      isWinner
    ) {
      setCompletedMissions((prev) => {
        if (prev.includes(uiSnapshot.missionId!)) return prev;
        const next = [...prev, uiSnapshot.missionId!];
        saveCompletedMissions(next);
        return next;
      });
    }
  }, [
    uiSnapshot?.phase,
    uiSnapshot?.mode,
    uiSnapshot?.matchId,
    uiSnapshot?.missionId,
    uiSnapshot?.winnerFactionId,
    uiSnapshot?.winnerCoalitionIds,
    isMultiplayer,
    savedMatch,
    selfFactionId,
  ]);

  // Hydrate persisted audio prefs & start Nepali folk soundtrack on first gesture
  useEffect(() => {
    gameAudio.setMuted(muted);
    gameAudio.setMusicMuted(musicMuted);
    voiceBarks.setGlobalMuted(muted);
    voiceBarks.setMuted(voiceMuted);
    saveAudioPrefs({ muted, musicMuted, voiceMuted });
  }, [muted, musicMuted, voiceMuted]);

  useEffect(() => {
    const unlock = () => {
      gameAudio.startSoundtrack();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      gameAudio.stopSoundtrack();
      voiceBarks.cancel();
      if (cmdErrorTimerRef.current) clearTimeout(cmdErrorTimerRef.current);
      if (trophyToastTimerRef.current) clearTimeout(trophyToastTimerRef.current);
      if (voiceCaptionTimerRef.current) clearTimeout(voiceCaptionTimerRef.current);
      if (saveNoticeTimerRef.current) clearTimeout(saveNoticeTimerRef.current);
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

  const showSaveNotice = useCallback((msg: string) => {
    setSaveNotice(msg);
    if (saveNoticeTimerRef.current) clearTimeout(saveNoticeTimerRef.current);
    saveNoticeTimerRef.current = window.setTimeout(() => {
      setSaveNotice(null);
      saveNoticeTimerRef.current = null;
    }, 2400);
  }, []);

  const handleSaveMatch = useCallback(() => {
    if (isMultiplayer || !snapshotRef.current || snapshotRef.current.phase !== 'active') return;
    const saved = saveSoloMatch(snapshotRef.current, selfFactionId);
    if (saved) {
      setSavedMatch(saved);
      showSaveNotice('Match saved');
    } else {
      showCmdError('Unable to save match in browser storage.');
    }
  }, [isMultiplayer, selfFactionId, showCmdError, showSaveNotice]);

  const handleResumeSavedMatch = useCallback(() => {
    const saved = loadSavedSoloMatch();
    if (!saved) {
      setSavedMatch(null);
      return;
    }
    snapshotRef.current = saved.snapshot;
    setUiSnapshot({ ...saved.snapshot });
    setSelfFactionId(saved.selfFactionId || 'player_0');
    setIsMultiplayer(false);
    setBuildMode(null);
    setSpeechTargetMode(null);
    setCameraMode('free');
    setPaused(false);
    setSimSpeed(1);
    setControlGroups({});
    matchTrackRef.current = {
      deflectedScandal: false,
      pactsSigned: 0,
      monsoonCaptures: 0,
      prevOwnedIds: new Set(
        saved.snapshot.provinces
          .filter((p) => p.ownerFactionId === (saved.selfFactionId || 'player_0'))
          .map((p) => p.id)
      ),
    };
    gameAudio.startSoundtrack();
    setPhase('playing');
  }, []);

  const handleQuickSelect = useCallback(
    (target: 'idle' | 'squads' | 'hero' | { group: number }) => {
      const snap = snapshotRef.current;
      if (!snap) return;
      const ownUnits = snap.units.filter((u) => u.factionId === selfFactionId);
      if (target === 'idle') {
        const idle = ownUnits.filter((u) => u.type === 'volunteer' && u.state === 'idle');
        if (idle.length === 0) {
          showCmdError('No idle volunteers right now.');
          return;
        }
        const pick = idle[idleCycleRef.current % idle.length];
        idleCycleRef.current++;
        selectRequestRef.current = { unitIds: [pick.id], jump: true };
      } else if (target === 'squads') {
        const squads = ownUnits.filter((u) => u.type !== 'volunteer');
        if (squads.length === 0) {
          showCmdError('No rally squads available yet.');
          return;
        }
        selectRequestRef.current = { unitIds: squads.map((u) => u.id), jump: true };
      } else if (target === 'hero') {
        const hero = ownUnits.find((u) => u.type === 'hero');
        if (!hero) {
          showCmdError('Leader is not on the field.');
          return;
        }
        selectRequestRef.current = { unitIds: [hero.id], jump: true };
      } else {
        const saved = controlGroupsRef.current[target.group] ?? [];
        const valid = saved.filter((id) => ownUnits.some((u) => u.id === id));
        if (valid.length === 0) {
          showCmdError(`Group F${target.group} is empty (Shift+F${target.group} to assign).`);
          return;
        }
        selectRequestRef.current = { unitIds: valid, jump: true };
      }
    },
    [selfFactionId, showCmdError]
  );

  const handleAssignControlGroup = useCallback(
    (groupNum: number) => {
      const ids = selectionRef.current.unitIds;
      if (ids.length === 0) {
        showCmdError(`Select units first, then Shift+F${groupNum}.`);
        return;
      }
      setControlGroups((prev) => ({ ...prev, [groupNum]: [...ids] }));
      showSaveNotice(`Assigned ${ids.length} to F${groupNum}`);
    },
    [showCmdError, showSaveNotice]
  );

  const handleFilterUnitType = useCallback((unitType: string) => {
    const snap = snapshotRef.current;
    if (!snap) return;
    const idSet = new Set(selectionRef.current.unitIds);
    const filtered = snap.units
      .filter((u) => idSet.has(u.id) && u.type === unitType)
      .map((u) => u.id);
    if (filtered.length > 0) {
      selectRequestRef.current = { unitIds: filtered, jump: false };
    }
  }, []);

  // Global keyboard shortcuts (H dock, M heatmap, C diplomacy, T policies, V camera mode, P pause, F1-F4 squads, Tab idle, Esc close all)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase !== 'playing') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'F1' || e.code === 'F2' || e.code === 'F3' || e.code === 'F4') {
        e.preventDefault();
        const grp = Number(e.code.slice(1));
        if (e.shiftKey) {
          handleAssignControlGroup(grp);
        } else {
          handleQuickSelect({ group: grp });
        }
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        const snap = snapshotRef.current;
        if (!snap) return;
        const hasIdle = snap.units.some(
          (u) => u.factionId === selfFactionId && u.type === 'volunteer' && u.state === 'idle'
        );
        handleQuickSelect(hasIdle ? 'idle' : 'hero');
        return;
      }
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
      } else if (e.code === 'KeyG' || e.key === '?') {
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
  }, [phase, isMultiplayer, selfFactionId, showCmdError, handleQuickSelect, handleAssignControlGroup]);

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
    await mpClientRef.current.connect(customServerUrl || undefined);
    return mpClientRef.current;
  }, [showCmdError, customServerUrl]);

  const handleStartSkirmish = useCallback(
    (cfg: {
      difficulty: Difficulty;
      rivalCount: number;
      victoryTarget: number;
      startingWeather: StartingWeatherOption;
    }) => {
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
      if (cfg.startingWeather !== 'dynamic') {
        match.weather = cfg.startingWeather as WeatherType;
        match.weatherRemainingSec = cfg.startingWeather === 'clear' ? 110 : 75;
      }
      snapshotRef.current = match;
      setUiSnapshot({ ...match });
      setSelfFactionId('player_0');
      setIsMultiplayer(false);
      setBuildMode(null);
      setSpeechTargetMode(null);
      setCameraMode('free');
      setPaused(false);
      setSimSpeed(1);
      setControlGroups({});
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
      setControlGroups({});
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

  const handleVoiceBark = useCallback(
    (ev: {
      factionId: string;
      colorHex: string;
      text?: string;
      kind: 'speech1' | 'speech2' | 'rally';
    }) => {
      const snap = snapshotRef.current;
      const fac = snap?.factions.find((f) => f.id === ev.factionId);
      if (!fac) return;
      voiceBarks.speak({
        archetypeId: fac.archetypeId,
        kind: ev.kind,
        speakerName: fac.name,
        color: ev.colorHex || fac.colorHex,
        priority: ev.factionId === selfFactionId,
      });
    },
    [selfFactionId]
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
    setVoiceCaption(null);
    voiceBarks.cancel();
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
        touchOrderMode={touchOrderMode}
        cameraJumpRef={cameraJumpRef}
        selectRequestRef={selectRequestRef}
        onVoiceBark={phase === 'playing' ? handleVoiceBark : undefined}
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
          voiceMuted={voiceMuted}
          onToggleMusic={() => {
            const next = !musicMuted;
            gameAudio.setMusicMuted(next);
            setMusicMuted(next);
            if (!next) gameAudio.startSoundtrack();
          }}
          onToggleVoice={() => {
            const next = !voiceMuted;
            voiceBarks.setMuted(next);
            setVoiceMuted(next);
          }}
          onOpenGuide={() => setGuideOpen(true)}
          onStartSkirmish={handleStartSkirmish}
          onStartCampaign={handleStartCampaign}
          hasSavedMatch={Boolean(savedMatch)}
          savedMatchLabel={
            savedMatch
              ? `${savedMatch.snapshot.mode === 'campaign' ? 'Campaign' : 'Skirmish'} · ${Math.floor(savedMatch.snapshot.elapsedSec)}s`
              : undefined
          }
          onResumeSavedMatch={handleResumeSavedMatch}
          room={room}
          selfPlayerId={selfFactionId}
          wsConnected={wsConnected}
          mpError={mpError}
          customServerUrl={customServerUrl}
          onCustomServerUrlChange={handleCustomServerUrlChange}
          onCreateRoom={async (target) => {
            setMpError(null);
            try {
              const cli = await ensureMpClient();
              cli.createRoom(playerName.trim() || 'Host', selectedArchetype, target, flagDesign);
            } catch (err) {
              setMpError(err instanceof Error ? err.message : 'Unable to reach multiplayer server. Try again.');
            }
          }}
          onJoinRoom={async (code) => {
            setMpError(null);
            try {
              const cli = await ensureMpClient();
              cli.joinRoom(code, playerName.trim() || 'Challenger', selectedArchetype, flagDesign);
            } catch (err) {
              setMpError(err instanceof Error ? err.message : 'Unable to reach multiplayer server. Try again.');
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
          touchOrderMode={touchOrderMode}
          onTouchOrderModeChange={setTouchOrderMode}
          musicMuted={musicMuted}
          voiceMuted={voiceMuted}
          voiceCaption={voiceCaption}
          musicMood={musicMood}
          dockCollapsed={dockCollapsed}
          muted={muted}
          saveNotice={saveNotice}
          controlGroups={controlGroups}
          trophyToast={trophyToast}
          cameraRect={cameraRect}
          provinceLabels={provinceLabels}
          spottedLabels={spottedLabels}
          onToggleDock={() => setDockCollapsed((v) => !v)}
          onToggleMute={() => {
            const next = !muted;
            gameAudio.setMuted(next);
            voiceBarks.setGlobalMuted(next);
            setMuted(next);
          }}
          onToggleMusic={() => {
            const next = !musicMuted;
            gameAudio.setMusicMuted(next);
            setMusicMuted(next);
            if (!next) gameAudio.startSoundtrack();
          }}
          onToggleVoice={() => {
            const next = !voiceMuted;
            voiceBarks.setMuted(next);
            setVoiceMuted(next);
          }}
          onSaveMatch={!isMultiplayer ? handleSaveMatch : undefined}
          onQuickSelect={handleQuickSelect}
          onAssignControlGroup={handleAssignControlGroup}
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
          onFilterUnitType={handleFilterUnitType}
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
