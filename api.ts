import type {
  AuthSession,
  Contestant,
  ContestantStatus,
  Criterion,
  DisplayData,
  Judge,
  ResultRow,
  ScoreRecord,
  ShowSettings,
  VoteCoupon,
  VotePublicData,
  VoterLookupResult,
  VoteStanding,
  VoteTopupRequest,
} from './types';

const STORAGE_KEY_URL = 'singing_live_apps_script_url';
const DEPRECATED_URLS = [
  'https://script.google.com/macros/s/AKfycbwA-zRKndu3wXlRN-d2_MUHkP4E4v2u_76n2d7BrPuM_oDHZBlavAagB51j0eChKNpXHQ/exec',
  'https://script.google.com/macros/s/AKfycbwJokytKbymjft87eMNUVGvh6Vg3ok2mnSDLWTgJrMom1K5AkiBgt3FEs9RmK0F_z4k/exec',
  'https://script.google.com/macros/s/AKfycbyrRMN1wq6I3UwqsM_zTH8rQ5Hslyx3OU6s6NtVdiGIgsvn-HVa34AfnM3UsCzUiJXp/exec',
  'https://script.google.com/macros/s/AKfycbya0mHYZ7zE20aHMAf1p5QC6UNQ6zmCAv0OF2pTivhbhR2oedXzrN4c0BHuDu-1XDFS/exec',
  'https://script.google.com/macros/s/AKfycbyYfdVTJdkulogpecAHQs_9ThZD8pZaI3TX1ybHx6FpR8_bJQloTJKJ6mzMBW-hF0N-/exec',
  'https://script.google.com/macros/s/AKfycbxXuaVVfQePLAxtgQXCWIuomFEYKW_ix8ki4_hodM59HpPTI5tKH9nCKlAom98NHZ-l/exec',
  'https://script.google.com/macros/s/AKfycbwhVMn04waTOwQxWPjjUmfmMZw_I6LfNDvEW4TvoE_Vxkv-JKIF9qbjh1LQ1ycIfpCi/exec',
  'https://script.google.com/macros/s/AKfycbxpJ16JLxpXpKMsFw9873P4r5ULJaH6eNJPun5YSIR-K4hWrMRmcqt9IdSOpI0Ixl1a/exec',
];
const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzaWGlni0XDug_Tx6_5n0oW29jgZSaBLgz_eYRV-9SkW4VGyFcnHQxJ1o3pSW7-e3yn/exec';

export function getAppsScriptUrl(explicitUrl?: string): string {
  if (explicitUrl) return explicitUrl.trim();
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('api');
    if (fromQuery) return fromQuery.trim();
    const fromStorage = window.localStorage.getItem(STORAGE_KEY_URL);
    if (fromStorage && !DEPRECATED_URLS.includes(fromStorage.trim())) {
      return fromStorage.trim();
    }
    if (fromStorage && DEPRECATED_URLS.includes(fromStorage.trim())) {
      window.localStorage.removeItem(STORAGE_KEY_URL);
    }
  }
  const envUrl =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_APPS_SCRIPT_URL) ||
    '';
  return (envUrl || DEFAULT_APPS_SCRIPT_URL).trim();
}

export function saveAppsScriptUrl(url: string): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY_URL, url.trim());
  }
}

export function normalizePhotoUrl(url?: string): string {
  const raw = (url || '').trim();
  if (!raw) return '';
  if (raw.startsWith('data:image/')) return raw;
  const driveMatch = raw.match(/drive\.google\.com\/file\/d\/([^/]+)/i) || raw.match(/[?&]id=([^&]+)/i);
  if (raw.includes('drive.google.com') && driveMatch?.[1]) {
    return `https://drive.google.com/thumbnail?id=${driveMatch[1]}&sz=w800`;
  }
  return raw;
}

export function compressImageToDataUrl(file: File, maxSize = 360, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('เบราว์เซอร์ไม่รองรับการย่อรูป'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 48000) {
          resolve(canvas.toDataURL('image/jpeg', 0.5));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

async function callGet<T>(baseUrl: string, action: string, params?: Record<string, string>): Promise<T> {
  const url = new URL(baseUrl);
  url.searchParams.set('action', action);
  if (params) {
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  }
  const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
  const json = await res.json();
  if (!json.ok) {
    throw new Error(json.error || 'เกิดข้อผิดพลาดในการดึงข้อมูล');
  }
  return json.data as T;
}

async function callPost<T>(baseUrl: string, body: Record<string, unknown>): Promise<T> {
  // Use text/plain to avoid CORS OPTIONS preflight against Google Apps Script
  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
    redirect: 'follow',
  });
  const json = await res.json();
  if (!json.ok) {
    throw new Error(json.error || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
  }
  return json.data as T;
}

export interface AdminDashboardData {
  settings: ShowSettings;
  round: string;
  contestants: Contestant[];
  judges: Judge[];
  criteria: Criterion[];
  scores: ScoreRecord[];
  results: ResultRow[];
}

export interface JudgeDashboardData {
  settings: Partial<ShowSettings>;
  round: string;
  contestants: Contestant[];
  criteria: Criterion[];
  myScores: ScoreRecord[];
}

export const singingApi = {
  getDisplayData(baseUrl: string): Promise<DisplayData> {
    return callGet<DisplayData>(baseUrl, 'getDisplayData');
  },

  login(baseUrl: string, role: 'admin' | 'judge', pin: string, judgeId?: string): Promise<AuthSession> {
    return callPost<Omit<AuthSession, 'pin'>>(baseUrl, {
      action: 'authLogin',
      role,
      pin,
      judgeId,
    }).then((data) => ({ ...data, pin }));
  },

  getAdminData(baseUrl: string, auth: AuthSession, round?: string): Promise<AdminDashboardData> {
    return callPost<AdminDashboardData>(baseUrl, { action: 'getAdminData', auth, round });
  },

  getJudgeData(baseUrl: string, auth: AuthSession, round?: string): Promise<JudgeDashboardData> {
    return callPost<JudgeDashboardData>(baseUrl, { action: 'getJudgeData', auth, round });
  },

  saveContestant(baseUrl: string, auth: AuthSession, payload: Partial<Contestant>): Promise<{ id: string }> {
    return callPost<{ id: string }>(baseUrl, { action: 'saveContestant', auth, payload });
  },

  deleteContestant(baseUrl: string, auth: AuthSession, id: string): Promise<{ deleted: string }> {
    return callPost<{ deleted: string }>(baseUrl, { action: 'deleteContestant', auth, id });
  },

  updateContestantStatus(
    baseUrl: string,
    auth: AuthSession,
    id: string,
    status: ContestantStatus
  ): Promise<{ id: string; status: ContestantStatus }> {
    return callPost(baseUrl, { action: 'updateContestantStatus', auth, id, status });
  },

  promoteContestants(
    baseUrl: string,
    auth: AuthSession,
    payload: { contestantIds: string[]; targetRound: string }
  ): Promise<{ promotedCount: number; skippedCount: number; targetRound: string }> {
    return callPost(baseUrl, { action: 'promoteContestants', auth, payload });
  },

  saveJudge(baseUrl: string, auth: AuthSession, payload: Partial<Judge>): Promise<{ id: string }> {
    return callPost<{ id: string }>(baseUrl, { action: 'saveJudge', auth, payload });
  },

  deleteJudge(baseUrl: string, auth: AuthSession, id: string): Promise<{ deleted: string }> {
    return callPost<{ deleted: string }>(baseUrl, { action: 'deleteJudge', auth, id });
  },

  saveCriteria(baseUrl: string, auth: AuthSession, payload: Criterion[]): Promise<{ count: number }> {
    return callPost<{ count: number }>(baseUrl, { action: 'saveCriteria', auth, payload });
  },

  saveScore(
    baseUrl: string,
    auth: AuthSession,
    payload: { contestantId: string; judgeId?: string; round?: string; subScores: Record<string, number> }
  ): Promise<{ contestantId: string; judgeId: string; round: string; totalScore: number; results: ResultRow[] }> {
    return callPost(baseUrl, { action: 'saveScore', auth, payload });
  },

  updateSettings(baseUrl: string, auth: AuthSession, payload: Partial<ShowSettings>): Promise<ShowSettings> {
    return callPost<ShowSettings>(baseUrl, { action: 'updateSettings', auth, payload });
  },

  calculateResults(baseUrl: string, auth: AuthSession, round?: string): Promise<ResultRow[]> {
    return callPost<ResultRow[]>(baseUrl, { action: 'calculateResults', auth, round });
  },

  registerContestant(
    baseUrl: string,
    payload: { name: string; song: string; artist?: string; phone?: string; photoUrl?: string }
  ): Promise<{ id: string; no: string; name: string; song: string; artist: string; round: string }> {
    return callPost(baseUrl, { action: 'registerContestant', payload });
  },

  getVoteData(baseUrl: string): Promise<VotePublicData> {
    return callGet<VotePublicData>(baseUrl, 'getVoteData');
  },

  lookupVoterCoupons(baseUrl: string, last4: string): Promise<VoterLookupResult> {
    return callGet<VoterLookupResult>(baseUrl, 'lookupVoterCoupons', { last4 });
  },

  submitVote(
    baseUrl: string,
    payload: {
      contestantId: string;
      mode: 'free' | 'coupon';
      deviceId?: string;
      couponCode?: string;
      sendPoints?: number;
    }
  ): Promise<{ ok: boolean; addedPoints: number; remainingPoints?: number; standings: VoteStanding[] }> {
    return callPost(baseUrl, { action: 'submitVote', payload });
  },

  submitTopupRequest(
    baseUrl: string,
    payload: { buyerName: string; phone: string; amount: number; points: number; slipUrl?: string }
  ): Promise<{ id: string; status: string }> {
    return callPost(baseUrl, { action: 'submitTopupRequest', payload });
  },

  getVoteAdminData(
    baseUrl: string,
    auth: AuthSession
  ): Promise<{ standings: VoteStanding[]; coupons: VoteCoupon[]; topups: VoteTopupRequest[] }> {
    return callPost(baseUrl, { action: 'getVoteAdminData', auth });
  },

  generateCoupons(
    baseUrl: string,
    auth: AuthSession,
    payload: { count: number; points: number; note?: string }
  ): Promise<{ created: VoteCoupon[] }> {
    return callPost(baseUrl, { action: 'generateCoupons', auth, payload });
  },

  addManualVote(
    baseUrl: string,
    auth: AuthSession,
    payload: { contestantId: string; points: number; note?: string }
  ): Promise<{ standings: VoteStanding[] }> {
    return callPost(baseUrl, { action: 'addManualVote', auth, payload });
  },

  reviewTopupRequest(
    baseUrl: string,
    auth: AuthSession,
    payload: { id: string; decision: 'approved' | 'rejected' }
  ): Promise<{ id: string; status: string; couponCode?: string }> {
    return callPost(baseUrl, { action: 'reviewTopupRequest', auth, payload });
  },

  resetCompetitionData(
    baseUrl: string,
    auth: AuthSession,
    includeVotes = true
  ): Promise<{ clearedSheets: string[]; currentRound: string }> {
    return callPost(baseUrl, { action: 'resetCompetitionData', auth, payload: { includeVotes } });
  },
};
