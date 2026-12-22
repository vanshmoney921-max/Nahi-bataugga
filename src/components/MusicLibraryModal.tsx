import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Music2,
  Pause,
  Pencil,
  Play,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  addCustomSongFile,
  formatFileSize,
  listCustomSongs,
  removeCustomSong,
  renameCustomSong,
  type CustomSong,
} from '../utils/customAudioLibrary';
import { AMBIENT_OPTIONS, type AmbientKind } from '../utils/ambientSound';

interface MusicLibraryModalProps {
  open: boolean;
  onClose: () => void;
  ambientKind: AmbientKind;
  ambientVolume: number;
  onAmbientChange: (kind: AmbientKind) => void;
  onVolumeChange: (vol: number) => void;
}

export const MusicLibraryModal: React.FC<MusicLibraryModalProps> = ({
  open,
  onClose,
  ambientKind,
  ambientVolume,
  onAmbientChange,
  onVolumeChange,
}) => {
  const [songs, setSongs] = useState<CustomSong[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setSongs(listCustomSongs());
    const handler = () => setSongs(listCustomSongs());
    window.addEventListener('bookit:songs-changed', handler);
    return () => window.removeEventListener('bookit:songs-changed', handler);
  }, [open]);

  if (!open) return null;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      let lastAdded: CustomSong | null = null;
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(file.name)) {
          setError('Please upload an audio file (.mp3, .wav, .m4a, .ogg, .aac).');
          continue;
        }
        if (file.size > 40 * 1024 * 1024) {
          setError(`"${file.name}" is over 40 MB. Please choose a smaller audio file.`);
          continue;
        }
        lastAdded = await addCustomSongFile(file);
      }
      setSongs(listCustomSongs());
      if (lastAdded) {
        onAmbientChange(`custom:${lastAdded.id}`);
      }
    } catch {
      setError('Could not save that audio file locally.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDelete = async (song: CustomSong) => {
    if (ambientKind === `custom:${song.id}`) {
      onAmbientChange('off');
    }
    await removeCustomSong(song.id);
    setSongs(listCustomSongs());
  };

  const commitRename = async (id: string) => {
    if (editName.trim()) {
      await renameCustomSong(id, editName);
      setSongs(listCustomSongs());
    }
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-[98] bg-slate-950/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
            <Music2 className="w-4 h-4 text-emerald-600" />
            <span>Study Music &amp; Smooth Sounds</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Volume & Active Bar */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 shrink-0">
          <Volume2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={ambientVolume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="flex-1 h-1.5 accent-emerald-600"
          />
          <span className="font-mono text-[11px] font-semibold w-10 text-right text-slate-700 dark:text-slate-200">
            {ambientKind === 'off' ? 'Off' : `${Math.round(ambientVolume * 100)}%`}
          </span>
          {ambientKind !== 'off' && (
            <button
              type="button"
              onClick={() => onAmbientChange('off')}
              className="px-2 py-1 rounded-md bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-100 font-semibold text-[11px]"
            >
              Stop
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 studio-scroll">
          {/* Upload Your Own Song */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900 dark:text-slate-100">Your Uploaded Songs</div>
                <div className="text-[11px] text-slate-500">
                  Saved on this device · selectable inside Pomodoro &amp; Zen Mode
                </div>
              </div>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Saving...' : 'Upload Song'}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
                multiple
                onChange={(e) => handleFiles(e.target.files)}
                className="hidden"
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px]">
                {error}
              </div>
            )}

            {songs.length === 0 ? (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full py-6 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 text-slate-500 dark:text-slate-400 flex flex-col items-center justify-center gap-1.5 transition-colors"
              >
                <Upload className="w-5 h-5 text-emerald-500" />
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Click to upload your favorite study song
                </span>
                <span className="text-[10px]">MP3, WAV, M4A, OGG, or AAC (up to 40 MB)</span>
              </button>
            ) : (
              <div className="space-y-1.5">
                {songs.map((song) => {
                  const active = ambientKind === `custom:${song.id}`;
                  return (
                    <div
                      key={song.id}
                      className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onAmbientChange(active ? 'off' : `custom:${song.id}`)}
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                        title={active ? 'Pause song' : 'Play song'}
                      >
                        {active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                      </button>

                      <div className="min-w-0 flex-1">
                        {editingId === song.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              autoFocus
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename(song.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              className="flex-1 px-2 py-0.5 rounded border border-emerald-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => commitRename(song.id)}
                              className="p-1 text-emerald-600"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {song.name}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {formatFileSize(song.size)} {active ? '· Playing on loop' : ''}
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(song.id);
                            setEditName(song.name);
                          }}
                          className="p-1.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-500"
                          title="Rename"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(song)}
                          className="p-1.5 rounded-md hover:bg-rose-100 dark:hover:bg-rose-950/60 text-slate-400 hover:text-rose-600"
                          title="Delete song"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Built-in Smooth Musical Loops */}
          <div className="space-y-2">
            <div>
              <div className="font-bold text-slate-900 dark:text-slate-100">Built-In Smooth Tracks</div>
              <div className="text-[11px] text-slate-500">
                Warm, low-fatigue musical loops — no harsh static or buzzing
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AMBIENT_OPTIONS.map((opt) => {
                const active = ambientKind === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onAmbientChange(opt.id)}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 ring-1 ring-emerald-500/30'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-base">{opt.emoji}</div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mt-1 text-[11px]">
                      {opt.label}
                    </div>
                    <div className="text-[10px] text-slate-500 leading-tight">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
