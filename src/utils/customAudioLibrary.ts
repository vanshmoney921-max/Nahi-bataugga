import { deleteBlob, getBlob, saveBlob } from '../db/storage';

export interface CustomSong {
  id: string;
  name: string;
  blobId: string;
  size: number;
  mimeType: string;
  addedAt: number;
}

const SONGS_KEY = 'bookit_custom_songs_v1';

export function listCustomSongs(): CustomSong[] {
  try {
    const raw = localStorage.getItem(SONGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomSongsMeta(songs: CustomSong[]): void {
  try {
    localStorage.setItem(SONGS_KEY, JSON.stringify(songs));
  } catch {
    // ignore quota
  }
  window.dispatchEvent(new CustomEvent('bookit:songs-changed', { detail: songs }));
}

export async function addCustomSongFile(file: File): Promise<CustomSong> {
  const id = `song_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const blobId = `audio_song_${id}`;
  await saveBlob(blobId, file);
  const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Untitled Song';
  const entry: CustomSong = {
    id,
    name: cleanName.slice(0, 64),
    blobId,
    size: file.size,
    mimeType: file.type || 'audio/mpeg',
    addedAt: Date.now(),
  };
  const next = [entry, ...listCustomSongs()];
  saveCustomSongsMeta(next);
  return entry;
}

export async function renameCustomSong(id: string, newName: string): Promise<void> {
  const clean = newName.trim().slice(0, 64);
  if (!clean) return;
  const next = listCustomSongs().map((s) => (s.id === id ? { ...s, name: clean } : s));
  saveCustomSongsMeta(next);
}

export async function removeCustomSong(id: string): Promise<void> {
  const current = listCustomSongs();
  const target = current.find((s) => s.id === id);
  if (target) {
    try {
      await deleteBlob(target.blobId);
    } catch {
      // ignore if already removed
    }
  }
  saveCustomSongsMeta(current.filter((s) => s.id !== id));
}

export async function getCustomSongUrl(song: CustomSong): Promise<string | null> {
  try {
    const blob = await getBlob(song.blobId);
    if (!blob) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
