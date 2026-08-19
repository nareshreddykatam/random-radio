import { useState, useEffect, useRef, useCallback } from 'react';
import { Song, PlaybackStatus, RepeatMode, ActiveFilter } from '@/types/music';
import { useShuffleQueue } from './useShuffleQueue';
import { useRecentlyPlayed } from './useRecentlyPlayed';

const VOLUME_KEY = 'indian_radio_volume';
const MUTED_KEY  = 'indian_radio_muted';
const FILTERS_KEY = 'indian_radio_filters';

export interface UseRadioPlayerOptions {
  allSongs: Song[];
}

export function useRadioPlayer({ allSongs }: UseRadioPlayerOptions) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [hasStarted, setHasStarted] = useState(false);
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedTime, setBufferedTime] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [activeFilters, setActiveFiltersState] = useState<ActiveFilter[]>([]);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isShuffle, setIsShuffle] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isBuffering, setIsBuffering] = useState(false);

  const consecutiveFailuresRef = useRef(0);
  const MAX_FAILURES = 5;

  const { addRecentlyPlayed, recentlyPlayed, clearRecentlyPlayed } = useRecentlyPlayed();

  const queueEngine = useShuffleQueue(allSongs);
  const {
    queue,
    currentIndex,
    currentSong,
    history,
    getNextTrack,
    getPreviousTrack,
    jumpToTrack,
    removeFromQueue,
    reshuffleQueue,
    initializeQueue,
    applyFilters,
  } = queueEngine;

  const currentSongRef = useRef<Song | null>(null);
  const repeatModeRef = useRef<RepeatMode>('off');
  const hasStartedRef = useRef(false);
  const isPlayingRef = useRef(false);
  const activeFiltersRef = useRef<ActiveFilter[]>([]);

  currentSongRef.current = currentSong;
  repeatModeRef.current = repeatMode;
  hasStartedRef.current = hasStarted;
  isPlayingRef.current = isPlaying;
  activeFiltersRef.current = activeFilters;

  // Initialize audio element
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    try {
      const sv = localStorage.getItem(VOLUME_KEY);
      if (sv !== null) {
        const v = parseFloat(sv);
        if (!isNaN(v) && v >= 0 && v <= 1) { audio.volume = v; setVolumeState(v); }
      } else { audio.volume = 0.85; }

      const sm = localStorage.getItem(MUTED_KEY);
      if (sm) { const m = sm === 'true'; audio.muted = m; setIsMuted(m); }

      const sf = localStorage.getItem(FILTERS_KEY);
      if (sf) { setActiveFiltersState(JSON.parse(sf)); }
    } catch (e) {}

    return () => { audio.pause(); audio.src = ''; audioRef.current = null; };
  }, []);

  // Load & play a track
  const loadAndPlayTrack = useCallback((track: Song | null, autoPlay = true) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!track) { setStatus('idle'); setIsPlaying(false); return; }

    setError(null);
    setStatus('loading');
    setIsBuffering(true);
    audio.pause();
    audio.src = track.audioUrl;
    audio.load();

    if (autoPlay) {
      audio.play()
        .then(() => {
          setStatus('playing');
          setIsPlaying(true);
          setIsBuffering(false);
          consecutiveFailuresRef.current = 0;
          addRecentlyPlayed(track);
        })
        .catch((err) => {
          if (err.name === 'NotAllowedError') {
            setStatus('paused');
            setIsPlaying(false);
            setIsBuffering(false);
          } else {
            handleAudioError();
          }
        });
    }
  }, [addRecentlyPlayed]); // eslint-disable-line react-hooks/exhaustive-deps

  // Audio event listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onPlay = () => { setIsPlaying(true); setStatus('playing'); setIsBuffering(false); };
    const onPause = () => { setIsPlaying(false); if (status !== 'loading' && status !== 'error') setStatus('paused'); };
    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      if (audio.buffered.length > 0) setBufferedTime(audio.buffered.end(audio.buffered.length - 1));
    };
    const onLoadedMetadata = () => { setDuration(audio.duration || 0); setIsBuffering(false); };
    const onDurationChange = () => { setDuration(audio.duration || 0); };
    const onWaiting = () => { setIsBuffering(true); };
    const onCanPlay = () => { setIsBuffering(false); if (status === 'loading') setStatus('playing'); };
    const onEnded = () => {
      if (repeatModeRef.current === 'one' && currentSongRef.current) {
        audio.currentTime = 0;
        audio.play().catch(console.error);
        return;
      }
      const next = getNextTrack();
      if (next) loadAndPlayTrack(next, true);
      else { setStatus('idle'); setIsPlaying(false); }
    };
    const onError = () => { handleAudioError(); };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [getNextTrack, loadAndPlayTrack, status]);

  const handleAudioError = useCallback(() => {
    consecutiveFailuresRef.current += 1;
    const title = currentSongRef.current?.title || 'Track';
    if (consecutiveFailuresRef.current >= MAX_FAILURES) {
      setError('Multiple tracks failed. Check your audio files.');
      setStatus('error'); setIsPlaying(false); setIsBuffering(false);
      return;
    }
    setError(`Unable to play "${title}". Skipping...`);
    setIsBuffering(true);
    setTimeout(() => {
      const next = getNextTrack();
      if (next) loadAndPlayTrack(next, true);
    }, 800);
  }, [getNextTrack, loadAndPlayTrack]);

  // Start Radio
  const startRadio = useCallback((filters: ActiveFilter[] = [], startSongId?: string) => {
    setHasStarted(true);
    setError(null);
    setActiveFiltersState(filters);
    try { localStorage.setItem(FILTERS_KEY, JSON.stringify(filters)); } catch (e) {}
    const first = initializeQueue(allSongs, filters, startSongId);
    if (first) loadAndPlayTrack(first, true);
    else { setError('No songs found. Add songs to your library to start.'); setStatus('error'); }
  }, [allSongs, initializeQueue, loadAndPlayTrack]);

  // Toggle Play/Pause
  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!hasStartedRef.current) { startRadio(activeFiltersRef.current); return; }
    if (isPlaying) {
      audio.pause();
    } else {
      if (!audio.src && currentSong) loadAndPlayTrack(currentSong, true);
      else audio.play().catch(() => { if (currentSong) loadAndPlayTrack(currentSong, true); });
    }
  }, [currentSong, isPlaying, loadAndPlayTrack, startRadio]);

  const play = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!hasStartedRef.current) { startRadio(activeFiltersRef.current); return; }
    audio.play().catch(console.warn);
  }, [startRadio]);

  const pause = useCallback(() => { audioRef.current?.pause(); }, []);

  const next = useCallback(() => {
    if (!hasStartedRef.current) { startRadio(activeFiltersRef.current); return; }
    const n = getNextTrack();
    if (n) loadAndPlayTrack(n, true);
  }, [getNextTrack, loadAndPlayTrack, startRadio]);

  const previous = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) { audio.currentTime = 0; setCurrentTime(0); return; }
    const p = getPreviousTrack();
    if (p) loadAndPlayTrack(p, true);
  }, [getPreviousTrack, loadAndPlayTrack]);

  const seek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio || isNaN(time)) return;
    const clamped = Math.max(0, Math.min(time, duration || 0));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, [duration]);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      if (clamped > 0 && audioRef.current.muted) { audioRef.current.muted = false; setIsMuted(false); }
    }
    try { localStorage.setItem(VOLUME_KEY, clamped.toString()); } catch (e) {}
  }, []);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = !isMuted;
    audio.muted = next;
    setIsMuted(next);
    try { localStorage.setItem(MUTED_KEY, next.toString()); } catch (e) {}
  }, [isMuted]);

  // Apply / update filters
  const setFilters = useCallback((filters: ActiveFilter[]) => {
    setActiveFiltersState(filters);
    try { localStorage.setItem(FILTERS_KEY, JSON.stringify(filters)); } catch (e) {}
    if (hasStartedRef.current) {
      const next = applyFilters(allSongs, filters);
      if (next) loadAndPlayTrack(next, true);
      else setError('No songs match the selected filters.');
    }
  }, [allSongs, applyFilters, loadAndPlayTrack]);

  // Jump to song from search/library
  const jumpToSong = useCallback((songId: string) => {
    if (!hasStartedRef.current) setHasStarted(true);
    const song = jumpToTrack(songId);
    if (song) loadAndPlayTrack(song, true);
  }, [jumpToTrack, loadAndPlayTrack]);

  const reshuffle = useCallback(() => { reshuffleQueue(); }, [reshuffleQueue]);

  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => { if (!prev) reshuffleQueue(); return !prev; });
  }, [reshuffleQueue]);

  const toggleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off');
  }, []);

  return {
    hasStarted, status, isPlaying, currentTime, duration, bufferedTime,
    volume, isMuted, activeFilters, repeatMode, isShuffle, error, isBuffering,
    currentSong, queue, currentIndex, history, recentlyPlayed,
    startRadio, togglePlay, play, pause, next, previous, seek,
    setVolume, toggleMute, setFilters, jumpToSong, clearRecentlyPlayed,
    removeFromQueue, reshuffle, toggleShuffle, setRepeatMode, toggleRepeatMode, setError,
  };
}
