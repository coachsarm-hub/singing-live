export type ContestantStatus = 'waiting' | 'live' | 'done';

export type DisplayMode = 'auto' | 'force_show' | 'force_hide';

export interface Contestant {
  id: string;
  no: string;
  name: string;
  song: string;
  artist: string;
  round: string;
  order: number;
  status: ContestantStatus;
  photoUrl?: string;
  phone?: string;
}

export interface Judge {
  id: string;
  name: string;
  role: string;
  pin?: string;
  active: boolean;
}

export interface Criterion {
  id: string;
  name: string;
  maxScore: number;
  order: number;
}

export interface ScoreRecord {
  contestantId: string;
  judgeId: string;
  round: string;
  subScores: Record<string, number>;
  totalScore: number;
  updatedAt: string;
}

export interface ResultRow {
  round: string;
  contestantId: string;
  no: string;
  name: string;
  song?: string;
  artist?: string;
  status?: ContestantStatus;
  photoUrl?: string;
  totalScore: number;
  averageScore: number;
  primaryScore?: number;
  scoredJudges: number;
  expectedJudges: number;
  isComplete: boolean;
  rank: number;
  updatedAt: string;
}

export interface ShowSettings {
  showName: string;
  showSubtitle: string;
  edition: string;
  currentRound: string;
  roundName: string;
  totalRounds: number;
  displayMode: DisplayMode;
  allowJudgeEdit?: boolean | string;
  tickerText: string;
  adminPin?: string;
}

export interface DisplayJudgeScore {
  judgeId: string;
  judgeName: string;
  judgeRole: string;
  hasScored: boolean;
  score: number | null;
}

export interface DisplayData {
  settings: ShowSettings;
  currentContestant: Contestant | null;
  nextContestant: Contestant | null;
  currentJudges: DisplayJudgeScore[];
  currentScoreSummary: {
    showScore: boolean;
    allJudgesScored: boolean;
    scoredJudges: number;
    expectedJudges: number;
    totalScore: number;
    averageScore: number;
  };
  leaderboard: ResultRow[];
  totalContestantsInRound: number;
  criteria: Criterion[];
  updatedAt: string;
}

export interface AuthSession {
  role: 'admin' | 'judge';
  pin: string;
  judgeId?: string;
  name: string;
  judgeRole?: string;
}
