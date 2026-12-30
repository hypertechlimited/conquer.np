import React, { useState } from 'react';
import { Trophy, Lock, Music2, VolumeX, HelpCircle, Mic, MicOff, Play } from 'lucide-react';
import {
  RARITY_STYLES,
  TROPHY_DEFS,
  type TrophyProgressData,
} from '../game/achievements';
import {
  ARCHETYPES,
  ARCHETYPE_LIST,
  CAMPAIGN_MISSIONS,
  FACTION_PALETTE,
} from '../game/config';
import {
  normalizeMpServerUrl,
  resolveMpServerUrl,
} from '../game/network';
import type { ArchetypeId, Difficulty, FlagDesign, RoomState } from '../game/types';
import { FlagBadge } from './FlagBadge';
import { FlagCustomizer } from './FlagCustomizer';

export type MenuTab = 'home' | 'skirmish' | 'campaign' | 'multiplayer' | 'trophies';

interface TitleAndLobbiesProps {
  tab: MenuTab;
  onTabChange: (t: MenuTab) => void;
  playerName: string;
  onPlayerNameChange: (n: string) => void;
  selectedArchetype: ArchetypeId;
  onArchetypeChange: (a: ArchetypeId) => void;
  flagDesign: FlagDesign;
  onFlagDesignChange: (f: FlagDesign) => void;
  completedMissions: number[];
  trophyProgress: TrophyProgressData;
  musicMuted: boolean;
  voiceMuted: boolean;
  onToggleMusic: () => void;
  onToggleVoice: () => void;
  onOpenGuide: () => void;
  onStartSkirmish: (cfg: {
    difficulty: Difficulty;
    rivalCount: number;
    victoryTarget: number;
    startingWeather: 'dynamic' | 'clear' | 'monsoon' | 'blizzard';
  }) => void;
  onStartCampaign: (missionId: number) => void;
  hasSavedMatch?: boolean;
  savedMatchLabel?: string;
  onResumeSavedMatch?: () => void;
  // Multiplayer props
  room: RoomState | null;
  selfPlayerId: string | null;
  wsConnected: boolean;
  mpError: string | null;
  customServerUrl: string;
  onCustomServerUrlChange: (url: string) => void;
  onCreateRoom: (victoryTarget: number) => void;
  onJoinRoom: (code: string) => void;
  onUpdateMpPlayer: (patch: { archetypeId?: ArchetypeId; ready?: boolean; flagDesign?: FlagDesign }) => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStartMpMatch: () => void;
  onLeaveRoom: () => void;
}

export const TitleAndLobbies: React.FC<TitleAndLobbiesProps> = ({
  tab,
  onTabChange,
  playerName,
  onPlayerNameChange,
  selectedArchetype,
  onArchetypeChange,
  flagDesign,
  onFlagDesignChange,
  completedMissions,
  trophyProgress,
  musicMuted,
  voiceMuted,
  onToggleMusic,
  onToggleVoice,
  onOpenGuide,
  onStartSkirmish,
  onStartCampaign,
  hasSavedMatch,
  savedMatchLabel,
  onResumeSavedMatch,
  room,
  selfPlayerId,
  wsConnected,
  mpError,
  customServerUrl,
  onCustomServerUrlChange,
  onCreateRoom,
  onJoinRoom,
  onUpdateMpPlayer,
  onAddBot,
  onRemoveBot,
  onStartMpMatch,
  onLeaveRoom,
}) => {
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [rivalCount, setRivalCount] = useState<number>(2);
  const [victoryTarget, setVictoryTarget] = useState<number>(5);
  const [startingWeather, setStartingWeather] = useState<'dynamic' | 'clear' | 'monsoon' | 'blizzard'>('dynamic');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [serverDraft, setServerDraft] = useState(customServerUrl);
  const [serverFormOpen, setServerFormOpen] = useState(false);
  const [serverInputError, setServerInputError] = useState<string | null>(null);

  const mpResolution = resolveMpServerUrl(customServerUrl);
  const mpConfigured = Boolean(mpResolution.url);

  const isHost = Boolean(room && selfPlayerId && room.hostPlayerId === selfPlayerId);
  const selfRoomPlayer = room?.players.find((p) => p.playerId === selfPlayerId);

  const handleSaveServerUrl = () => {
    const trimmed = serverDraft.trim();
    if (!trimmed) {
      setServerInputError(null);
      onCustomServerUrlChange('');
      setServerFormOpen(false);
      return;
    }
    const check = normalizeMpServerUrl(trimmed);
    if (!check.url) {
      setServerInputError(check.error || 'Invalid server URL.');
      return;
    }
    setServerInputError(null);
    setServerDraft(check.url);
    onCustomServerUrlChange(check.url);
    setServerFormOpen(false);
  };

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (tab === 'home') {
    return (
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-5 sm:p-8 md:p-10">
        {/* Clean top bar: region note + unboxed secondary navigation */}
        <header className="flex items-center justify-between gap-4">
          <div className="text-xs font-medium text-[#111820]/75 drop-shadow-[0_1px_6px_rgba(255,255,255,0.8)] whitespace-nowrap">
            Nepal · 7 Federal Provinces
          </div>
          <nav className="pointer-events-auto flex items-center gap-4 sm:gap-5 text-xs sm:text-sm font-semibold text-[#111820] drop-shadow-[0_1px_8px_rgba(255,255,255,0.85)]">
            <button
              onClick={() => onTabChange('campaign')}
              className="hover:text-[#b83f2a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Campaign
            </button>
            <button
              onClick={() => onTabChange('multiplayer')}
              className="hover:text-[#b83f2a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Multiplayer
            </button>
            <button
              onClick={() => onTabChange('trophies')}
              className="inline-flex items-center gap-1.5 hover:text-[#b83f2a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trophy className="h-3.5 w-3.5 text-[#a16c00]" />
              <span className="font-mono-num">
                {trophyProgress.unlockedIds.length}/{TROPHY_DEFS.length}
              </span>
            </button>
            <button
              onClick={onOpenGuide}
              className="inline-flex items-center gap-1 hover:text-[#b83f2a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Guide</span>
            </button>
          </nav>
        </header>

        {/* Sunlit open-air hero block: title, unboxed subtitle, one primary CTA */}
        <div className="max-w-lg pb-4 sm:pb-6">
          <h1 className="font-display text-balance text-5xl font-bold tracking-tight text-[#111820] drop-shadow-[0_2px_18px_rgba(255,255,255,0.85)] sm:text-6xl">
            Ballot of the Peaks
          </h1>
          <p className="mt-2.5 max-w-sm text-sm sm:text-base leading-relaxed font-medium text-[#1b2733] drop-shadow-[0_1px_10px_rgba(255,255,255,0.9)]">
            Command rallies across the Himal, Pahad, and Terai to win Nepal&apos;s seven provinces.
          </p>

          <div className="pointer-events-auto mt-5 flex flex-wrap items-center gap-4">
            <button
              onClick={() => onTabChange('skirmish')}
              className="rounded-md bg-[#d14b34] px-6 py-3 text-sm font-semibold text-[#f5f2eb] shadow-lg transition-colors hover:bg-[#b83f2a] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Play Skirmish
            </button>
            {hasSavedMatch && onResumeSavedMatch && (
              <button
                onClick={onResumeSavedMatch}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#111820]/90 px-4 py-3 text-sm font-semibold text-[#f5f2eb] shadow-md transition-colors hover:bg-[#1c2836] whitespace-nowrap shrink-0 cursor-pointer"
                title={savedMatchLabel ? `Resume ${savedMatchLabel}` : 'Resume saved solo match'}
              >
                <Play className="h-4 w-4 text-[#7ce0a8]" />
                <span>Resume{savedMatchLabel ? ` · ${savedMatchLabel}` : ''}</span>
              </button>
            )}
          </div>
        </div>

        {/* Quiet bottom utility strip */}
        <footer className="flex flex-wrap items-center justify-between gap-3 text-xs font-medium text-[#111820]/80 drop-shadow-[0_1px_6px_rgba(255,255,255,0.75)]">
          <span>Fictionalized civic strategy diorama</span>
          <div className="pointer-events-auto flex items-center gap-4">
            <span className="hidden lg:inline text-[#111820]/70">
              WASD Pan · Scroll Zoom · Space HQ
            </span>
            <button
              onClick={onToggleVoice}
              className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[#111820] hover:bg-[#111820]/10 whitespace-nowrap cursor-pointer"
              aria-label={voiceMuted ? 'Enable voices' : 'Mute voices'}
            >
              {voiceMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{voiceMuted ? 'Voices off' : 'Voices'}</span>
            </button>
            <button
              onClick={onToggleMusic}
              className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[#111820] hover:bg-[#111820]/10 whitespace-nowrap cursor-pointer"
              aria-label={musicMuted ? 'Enable music' : 'Mute music'}
            >
              {musicMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Music2 className="h-3.5 w-3.5" />}
              <span>{musicMuted ? 'Music off' : 'Folk music'}</span>
            </button>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#f5f2eb]/16 bg-[#111820]/94 p-6 shadow-2xl">
        {/* Top panel bar */}
        <div className="flex items-center justify-between border-b border-[#f5f2eb]/12 pb-4">
          <div className="flex flex-wrap items-center gap-4">
            <h2 className="font-display text-2xl font-bold text-[#f5f2eb]">
              {tab === 'skirmish' && 'Skirmish Setup'}
              {tab === 'campaign' && 'Nepal Campaign'}
              {tab === 'multiplayer' && (room ? `Room ${room.code}` : 'Online Multiplayer')}
              {tab === 'trophies' && 'Trophy Room'}
            </h2>
            <div className="flex items-center gap-1 rounded-md bg-[#f5f2eb]/8 p-1 text-xs">
              {(['skirmish', 'campaign', 'multiplayer', 'trophies'] as MenuTab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => onTabChange(t)}
                  className={`rounded px-3 py-1.5 font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tab === t ? 'bg-[#d14b34] text-[#f5f2eb]' : 'text-[#f5f2eb]/70 hover:text-[#f5f2eb]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => {
              if (room) onLeaveRoom();
              onTabChange('home');
            }}
            className="rounded px-3 py-1.5 text-xs font-medium text-[#f5f2eb]/75 hover:bg-[#f5f2eb]/10 hover:text-[#f5f2eb] cursor-pointer"
          >
            Back
          </button>
        </div>

        {/* SKIRMISH TAB */}
        {tab === 'skirmish' && (
          <div className="mt-5 grid gap-6 md:grid-cols-[1.45fr_1fr]">
            <div>
              <div className="text-xs font-semibold text-[#f5f2eb]/70 mb-2">Choose Your Archetype</div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {ARCHETYPE_LIST.map((aid) => {
                  const a = ARCHETYPES[aid];
                  const active = selectedArchetype === aid;
                  return (
                    <button
                      key={aid}
                      onClick={() => onArchetypeChange(aid)}
                      className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#d14b34] bg-[#d14b34]/18'
                          : 'border-[#f5f2eb]/12 bg-[#f5f2eb]/4 hover:border-[#f5f2eb]/30'
                      }`}
                    >
                      <div className="font-semibold text-sm text-[#f5f2eb]">{a.title}</div>
                      <div className="text-[11px] text-[#f4c84d] mt-0.5">{a.subtitle}</div>
                      <div className="mt-1.5 text-xs text-[#f5f2eb]/70 leading-snug">{a.trait}</div>
                      <div className="mt-2 text-[11px] text-[#f5f2eb]/55">
                        {a.speech1.name} · {a.speech2.name}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-4">
                <FlagCustomizer value={flagDesign} onChange={onFlagDesignChange} compact />
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 border-t border-[#f5f2eb]/10 pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#f5f2eb]/70 mb-1.5">Leader Name</label>
                  <input
                    value={playerName}
                    onChange={(e) => onPlayerNameChange(e.target.value)}
                    maxLength={20}
                    placeholder="Your Campaign Name"
                    className="w-full rounded-md border border-[#f5f2eb]/18 bg-[#0b1117] px-3 py-2 text-sm text-[#f5f2eb] focus:border-[#d14b34] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#f5f2eb]/70 mb-1.5">AI Difficulty</div>
                  <div className="grid grid-cols-4 gap-1">
                    {(['calm', 'standard', 'fierce', 'master'] as Difficulty[]).map((d) => (
                      <button
                        key={d}
                        onClick={() => setDifficulty(d)}
                        className={`rounded py-2 text-[11px] font-medium capitalize cursor-pointer ${
                          difficulty === d
                            ? d === 'master'
                              ? 'bg-[#d14b34] text-[#f5f2eb]'
                              : 'bg-[#f4c84d] text-[#111820]'
                            : 'bg-[#f5f2eb]/8 text-[#f5f2eb]/80 hover:bg-[#f5f2eb]/14'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#f5f2eb]/70 mb-1.5">AI Rivals</div>
                    <div className="grid grid-cols-3 gap-1">
                      {[1, 2, 3].map((n) => (
                        <button
                          key={n}
                          onClick={() => setRivalCount(n)}
                          className={`rounded py-2 text-xs font-mono-num font-semibold cursor-pointer ${
                            rivalCount === n ? 'bg-[#f5f2eb] text-[#111820]' : 'bg-[#f5f2eb]/8 text-[#f5f2eb]/80'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#f5f2eb]/70 mb-1.5">Mandate Goal</div>
                    <div className="grid grid-cols-2 gap-1">
                      {[4, 5].map((t) => (
                        <button
                          key={t}
                          onClick={() => setVictoryTarget(t)}
                          className={`rounded py-2 text-xs font-mono-num font-semibold cursor-pointer ${
                            victoryTarget === t ? 'bg-[#f5f2eb] text-[#111820]' : 'bg-[#f5f2eb]/8 text-[#f5f2eb]/80'
                          }`}
                        >
                          {t}/7
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#f5f2eb]/70 mb-1.5">Starting Weather</div>
                  <div className="grid grid-cols-4 gap-1">
                    {([
                      { id: 'dynamic', label: 'Auto' },
                      { id: 'clear', label: 'Clear' },
                      { id: 'monsoon', label: 'Monsoon' },
                      { id: 'blizzard', label: 'Blizzard' },
                    ] as const).map((w) => (
                      <button
                        key={w.id}
                        onClick={() => setStartingWeather(w.id)}
                        className={`rounded py-2 text-[11px] font-medium cursor-pointer ${
                          startingWeather === w.id
                            ? 'bg-[#6cb8ff] text-[#111820]'
                            : 'bg-[#f5f2eb]/8 text-[#f5f2eb]/80 hover:bg-[#f5f2eb]/14'
                        }`}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                onClick={() =>
                  onStartSkirmish({ difficulty, rivalCount, victoryTarget, startingWeather })
                }
                className="w-full rounded-md bg-[#d14b34] py-3 text-sm font-semibold text-[#f5f2eb] transition-colors hover:bg-[#b83f2a] cursor-pointer"
              >
                Start Skirmish Match
              </button>
            </div>
          </div>
        )}

        {/* CAMPAIGN TAB */}
        {tab === 'campaign' && (
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {CAMPAIGN_MISSIONS.map((m) => {
              const done = completedMissions.includes(m.id);
              const arch = ARCHETYPES[m.playerStart.archetypeId];
              return (
                <div
                  key={m.id}
                  className="flex flex-col justify-between rounded-lg border border-[#f5f2eb]/14 bg-[#f5f2eb]/4 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-[#f4c84d]">
                      <span>{m.subtitle}</span>
                      {done && <span className="text-[#4cd97b] font-semibold">Completed</span>}
                    </div>
                    <h3 className="font-display mt-1 text-lg font-bold text-[#f5f2eb]">{m.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#f5f2eb]/78">{m.objective}</p>
                    <div className="mt-3 text-[11px] text-[#f5f2eb]/60 space-y-1">
                      <div>Focus: {m.provinceFocus}</div>
                      <div>Leader: {arch.title}</div>
                      <div>Rivals: {m.rivals.length} AI coalition{m.rivals.length > 1 ? 's' : ''}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => onStartCampaign(m.id)}
                    className="mt-4 w-full rounded-md bg-[#d14b34] py-2.5 text-xs font-semibold text-[#f5f2eb] transition-colors hover:bg-[#b83f2a] cursor-pointer"
                  >
                    {done ? 'Replay Mission' : 'Launch Mission'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* MULTIPLAYER TAB */}
        {tab === 'multiplayer' && !room && (
          <div className="mt-5 space-y-4">
            {!mpConfigured && (
              <div className="rounded-lg border border-[#f4c84d]/35 bg-[#f4c84d]/10 p-4 text-xs text-[#f5f2eb]/88">
                <div className="font-semibold text-[#f4c84d]">
                  Static Host Mode · Solo Modes Ready
                </div>
                <p className="mt-1 leading-relaxed text-[#f5f2eb]/76">
                  This site is running on static hosting without a live WebSocket backend. Skirmish vs AI and the 3-Mission Campaign run directly in your browser. To join online rooms, configure an external game server URL below or set <span className="font-mono text-[#f5f2eb]">VITE_MP_SERVER_URL</span> in GitHub Actions.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => onTabChange('skirmish')}
                    className="rounded-md bg-[#d14b34] px-3.5 py-2 text-xs font-semibold text-[#f5f2eb] hover:bg-[#b83f2a] whitespace-nowrap cursor-pointer"
                  >
                    Play Skirmish vs AI
                  </button>
                  <button
                    onClick={() => setServerFormOpen((v) => !v)}
                    className="rounded-md border border-[#f5f2eb]/20 bg-[#f5f2eb]/8 px-3.5 py-2 text-xs font-medium text-[#f5f2eb] hover:bg-[#f5f2eb]/14 whitespace-nowrap cursor-pointer"
                  >
                    {serverFormOpen ? 'Hide Server Settings' : 'Connect Custom Server'}
                  </button>
                </div>
              </div>
            )}

            {(mpConfigured || serverFormOpen) && (
              <div className="rounded-lg border border-[#f5f2eb]/12 bg-[#f5f2eb]/4 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#f5f2eb]/70">
                    Server:{' '}
                    <span className="font-mono text-[#f5f2eb]/92">
                      {mpResolution.url ?? 'Not configured'}
                    </span>
                    {mpResolution.source === 'custom' && ' · Custom'}
                    {mpResolution.source === 'env' && ' · Configured'}
                    {mpResolution.source === 'same_host' && ' · Local Host'}
                  </span>
                  <button
                    onClick={() => {
                      setServerDraft(customServerUrl || mpResolution.url || '');
                      setServerInputError(null);
                      setServerFormOpen((v) => !v);
                    }}
                    className="text-[11px] font-medium text-[#6cb8ff] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    {serverFormOpen ? 'Close' : 'Change Server'}
                  </button>
                </div>
                {serverFormOpen && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <input
                      value={serverDraft}
                      onChange={(e) => setServerDraft(e.target.value)}
                      placeholder="wss://your-server.example.com/ws"
                      className="min-w-[220px] flex-1 rounded-md border border-[#f5f2eb]/20 bg-[#0b1117] px-3 py-2 font-mono text-xs text-[#f5f2eb] focus:border-[#f4c84d] focus:outline-none"
                    />
                    <button
                      onClick={handleSaveServerUrl}
                      className="rounded-md bg-[#f4c84d] px-3.5 py-2 text-xs font-semibold text-[#111820] hover:bg-[#eab833] whitespace-nowrap cursor-pointer"
                    >
                      Save URL
                    </button>
                    {customServerUrl && (
                      <button
                        onClick={() => {
                          setServerDraft('');
                          setServerInputError(null);
                          onCustomServerUrlChange('');
                          setServerFormOpen(false);
                        }}
                        className="rounded-md border border-[#f5f2eb]/18 px-3 py-2 text-xs text-[#f5f2eb]/75 hover:bg-[#f5f2eb]/10 whitespace-nowrap cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    {serverInputError && (
                      <p className="w-full text-[11px] text-[#f27b67]">{serverInputError}</p>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#f5f2eb]/70 mb-1.5">Display Name</label>
                  <input
                    value={playerName}
                    onChange={(e) => onPlayerNameChange(e.target.value)}
                    maxLength={20}
                    placeholder="Your Campaign Name"
                    className="w-full rounded-md border border-[#f5f2eb]/18 bg-[#0b1117] px-3 py-2 text-sm text-[#f5f2eb] focus:border-[#d14b34] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#f5f2eb]/70 mb-1.5">Archetype</div>
                  <div className="grid grid-cols-2 gap-2">
                    {ARCHETYPE_LIST.map((aid) => (
                      <button
                        key={aid}
                        onClick={() => onArchetypeChange(aid)}
                        className={`rounded border px-3 py-2 text-left text-xs cursor-pointer ${
                          selectedArchetype === aid
                            ? 'border-[#d14b34] bg-[#d14b34]/20 text-[#f5f2eb]'
                            : 'border-[#f5f2eb]/12 bg-[#f5f2eb]/4 text-[#f5f2eb]/75'
                        }`}
                      >
                        {ARCHETYPES[aid].title}
                      </button>
                    ))}
                  </div>
                </div>

                <FlagCustomizer value={flagDesign} onChange={onFlagDesignChange} compact />

                <button
                  onClick={() => onCreateRoom(victoryTarget)}
                  disabled={!mpConfigured}
                  className="w-full rounded-md bg-[#d14b34] py-3 text-sm font-semibold text-[#f5f2eb] hover:bg-[#b83f2a] disabled:opacity-40 cursor-pointer"
                >
                  Create Room (Up to 4 Players)
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-lg border border-[#f5f2eb]/12 bg-[#f5f2eb]/4 p-5">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#f5f2eb]">Join With Room Code</h3>
                  <p className="mt-1 text-xs text-[#f5f2eb]/70">
                    Enter a friend&apos;s 4-character room code to enter their real-time Nepal election match.
                  </p>
                  <div className="mt-4 flex gap-2">
                    <input
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))}
                      placeholder="AB12"
                      className="font-mono-num w-36 rounded-md border border-[#f5f2eb]/20 bg-[#0b1117] px-3 py-2.5 text-center text-lg font-semibold tracking-widest text-[#f5f2eb] focus:border-[#f4c84d] focus:outline-none"
                    />
                    <button
                      onClick={() => onJoinRoom(joinCode)}
                      disabled={joinCode.length !== 4 || !mpConfigured}
                      className="flex-1 rounded-md bg-[#f4c84d] px-4 py-2.5 text-sm font-semibold text-[#111820] disabled:opacity-40 cursor-pointer"
                    >
                      Join Room
                    </button>
                  </div>
                  {mpError && <p className="mt-3 text-xs text-[#f27b67]">{mpError}</p>}
                </div>
                <div className="mt-6 text-[11px] text-[#f5f2eb]/55">
                  {wsConnected
                    ? 'Connected to live game server'
                    : mpConfigured
                    ? 'Connects to live game server when you create or join'
                    : 'Solo modes work without a server · Set a wss:// server for online rooms'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MULTIPLAYER ACTIVE ROOM LOBBY */}
        {tab === 'multiplayer' && room && (
          <div className="mt-5 grid gap-6 md:grid-cols-[1.3fr_1fr]">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="font-mono-num rounded bg-[#f4c84d] px-3 py-1 text-base font-bold tracking-widest text-[#111820]">
                    {room.code}
                  </span>
                  <button
                    onClick={copyCode}
                    className="rounded border border-[#f5f2eb]/20 px-2.5 py-1 text-xs text-[#f5f2eb]/80 hover:bg-[#f5f2eb]/10 cursor-pointer"
                  >
                    {copied ? 'Copied' : 'Copy Code'}
                  </button>
                </div>
                <span className="text-xs text-[#f5f2eb]/65">
                  {room.players.length}/{room.maxPlayers} Seats · First to {room.victoryTarget}/7
                </span>
              </div>

              <div className="space-y-2">
                {room.players.map((p) => {
                  const pal = FACTION_PALETTE[p.colorIndex % FACTION_PALETTE.length];
                  return (
                    <div
                      key={p.playerId}
                      className="flex items-center justify-between rounded-md border border-[#f5f2eb]/12 bg-[#f5f2eb]/4 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <FlagBadge
                          design={p.flagDesign}
                          fallbackColor={pal.hex}
                          width={30}
                          height={19}
                        />
                        <div>
                          <div className="text-sm font-semibold text-[#f5f2eb]">
                            {p.name}
                            {p.isHost && <span className="ml-2 text-[11px] font-normal text-[#f4c84d]">Host</span>}
                            {p.isBot && <span className="ml-2 text-[11px] font-normal text-[#f5f2eb]/55">AI Bot</span>}
                          </div>
                          <div className="text-[11px] text-[#f5f2eb]/65">{ARCHETYPES[p.archetypeId].title}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs ${p.ready ? 'text-[#4cd97b]' : 'text-[#f5f2eb]/50'}`}>
                          {p.ready ? 'Ready' : 'Waiting'}
                        </span>
                        {isHost && p.isBot && (
                          <button
                            onClick={() => onRemoveBot(p.playerId)}
                            className="rounded px-2 py-0.5 text-[11px] text-[#f27b67] hover:bg-[#f27b67]/15 cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {isHost && room.players.length < room.maxPlayers && (
                <button
                  onClick={onAddBot}
                  className="mt-3 rounded border border-[#f5f2eb]/20 px-3.5 py-2 text-xs font-medium text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/10 cursor-pointer"
                >
                  + Add AI Rival Bot
                </button>
              )}
              {mpError && <p className="mt-2 text-xs text-[#f27b67]">{mpError}</p>}
            </div>

            <div className="flex flex-col justify-between gap-4 border-t border-[#f5f2eb]/10 pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <div>
                <div className="text-xs font-semibold text-[#f5f2eb]/70 mb-2">Switch Your Archetype</div>
                <div className="grid grid-cols-1 gap-1.5">
                  {ARCHETYPE_LIST.map((aid) => (
                    <button
                      key={aid}
                      onClick={() => {
                        onArchetypeChange(aid);
                        onUpdateMpPlayer({ archetypeId: aid });
                      }}
                      className={`rounded border px-3 py-2 text-left text-xs cursor-pointer ${
                        selfRoomPlayer?.archetypeId === aid
                          ? 'border-[#d14b34] bg-[#d14b34]/20 text-[#f5f2eb]'
                          : 'border-[#f5f2eb]/12 bg-[#f5f2eb]/4 text-[#f5f2eb]/75'
                      }`}
                    >
                      <span className="font-semibold">{ARCHETYPES[aid].title}</span>
                      <span className="ml-2 text-[#f5f2eb]/55">{ARCHETYPES[aid].subtitle}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3">
                  <FlagCustomizer
                    value={flagDesign}
                    onChange={(next) => {
                      onFlagDesignChange(next);
                      onUpdateMpPlayer({ flagDesign: next });
                    }}
                    compact
                  />
                </div>
              </div>

              <div className="space-y-2">
                {!isHost && selfRoomPlayer && (
                  <button
                    onClick={() => onUpdateMpPlayer({ ready: !selfRoomPlayer.ready })}
                    className={`w-full rounded-md py-2.5 text-sm font-semibold cursor-pointer ${
                      selfRoomPlayer.ready
                        ? 'bg-[#2a9d7f] text-[#f5f2eb]'
                        : 'bg-[#f4c84d] text-[#111820]'
                    }`}
                  >
                    {selfRoomPlayer.ready ? 'Ready (Click to Unready)' : 'Mark Ready'}
                  </button>
                )}
                {isHost && (
                  <button
                    onClick={onStartMpMatch}
                    disabled={room.players.length < 2}
                    className="w-full rounded-md bg-[#d14b34] py-3 text-sm font-semibold text-[#f5f2eb] hover:bg-[#b83f2a] disabled:opacity-40 cursor-pointer"
                  >
                    Launch Multiplayer Match
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
        {/* SATIRICAL TROPHY ROOM TAB */}
        {tab === 'trophies' && (
          <div className="mt-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#f5f2eb]/70">
              <span>
                Hall of Satirical Campaign Honors ·{' '}
                <span className="font-mono-num font-semibold text-[#f4c84d]">
                  {trophyProgress.unlockedIds.length}/{TROPHY_DEFS.length}
                </span>{' '}
                unlocked
              </span>
              <span className="font-mono-num text-[#f5f2eb]/55">
                {trophyProgress.stats.wins}W · {trophyProgress.stats.scandalsContained} scandals contained ·{' '}
                {trophyProgress.stats.speechesDelivered} speeches
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {TROPHY_DEFS.map((t) => {
                const unlocked = trophyProgress.unlockedIds.includes(t.id);
                const val = Math.min(t.goal, trophyProgress.stats[t.statKey]);
                const pct = Math.round((val / t.goal) * 100);
                const st = RARITY_STYLES[t.rarity];

                return (
                  <div
                    key={t.id}
                    className="rounded-lg border p-3.5 transition-colors"
                    style={{
                      borderColor: unlocked ? st.border : 'rgba(245,242,235,0.12)',
                      backgroundColor: unlocked ? st.bg : 'rgba(245,242,235,0.03)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {unlocked ? (
                          <Trophy className="h-4 w-4 shrink-0" style={{ color: st.color }} />
                        ) : (
                          <Lock className="h-4 w-4 shrink-0 text-[#f5f2eb]/35" />
                        )}
                        <div>
                          <div className="text-sm font-bold text-[#f5f2eb] leading-tight">
                            {t.title}
                          </div>
                          <div className="text-[10px] text-[#f5f2eb]/55">{t.subtitle}</div>
                        </div>
                      </div>
                      <span
                        className="text-[10px] font-medium shrink-0"
                        style={{ color: unlocked ? st.color : 'rgba(245,242,235,0.45)' }}
                      >
                        {st.label}
                      </span>
                    </div>

                    <p className="mt-2 text-[11px] leading-snug text-[#f5f2eb]/76 italic">
                      &ldquo;{t.caption}&rdquo;
                    </p>

                    <div className="mt-2.5 flex items-center justify-between text-[10px] font-mono-num">
                      <span style={{ color: unlocked ? st.color : 'rgba(245,242,235,0.55)' }}>
                        {unlocked
                          ? `Earned ${trophyProgress.unlockedAt[t.id] ?? ''}`
                          : `${val}/${t.goal}`}
                      </span>
                      <span className="text-[#f5f2eb]/45">{pct}%</span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#f5f2eb]/12">
                      <div
                        className="h-full transition-all duration-200"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: unlocked ? st.color : 'rgba(245,242,235,0.35)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
