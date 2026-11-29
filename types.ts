export type ContestantStatus = 'waiting' | 'live' | 'done';

export type DisplayMode = 'auto' | 'force_show' | 'force_hide';

export type VoteMode = 'free' | 'coupon' | 'both';

export interface VoteStanding {
  contestantId: string;
  no: string;
  name: string;
  song?: string;
  photoUrl?: string;
  votes: number;
}

export interface VoteCoupon {
  code: string;
  points: number;
  remainingPoints?: number;
  phoneLast4?: string;
  used: boolean;
  usedByContestantId?: string;
  usedAt?: string;
  note?: string;
}

export interface VoterLookupResult {
  totalRemaining: number;
  activeCoupons: VoteCoupon[];
  pendingTopups: { id: string; buyerName: string; amount: number; points: number; status: string }[];
}

export interface VoteTopupRequest {
  id: string;
  buyerName: string;
  phone: string;
  amount: number;
  points: number;
  slipUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  couponCode?: string;
  createdAt: string;
}

export interface VotePublicData {
  voteEnabled: boolean;
  voteMode: VoteMode;
  awardTitle: string;
  showVoteOnDisplay: boolean;
  bankName: string;
  bankAccountNo: string;
  bankAccountName: string;
  votePricePerPoint: number;
  contestants: Contestant[];
  standings: VoteStanding[];
}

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
  voteEnabled?: boolean | string;
  voteMode?: VoteMode;
  showVoteOnDisplay?: boolean | string;
  awardTitle?: string;
  bankName?: string;
  bankAccountNo?: string;
  bankAccountName?: string;
  votePricePerPoint?: number | string;
  announcementMode?: 'none' | 'suspense' | 'winner' | 'popular' | 'custom';
  announcementTitle?: string;
  announcementSubtitle?: string;
  announcementContestantId?: string;
  announcementScoreText?: string;
  subAwardsJson?: string;
}

export interface SubAwardItem {
  id: string;
  title: string;
  contestantId?: string;
  no?: string;
  name: string;
  photoUrl?: string;
  scoreText?: string;
}

export interface AwardAnnouncement {
  mode: 'none' | 'suspense' | 'winner' | 'popular' | 'custom';
  title: string;
  subtitle: string;
  contestantId?: string;
  no?: string;
  name?: string;
  song?: string;
  artist?: string;
  photoUrl?: string;
  scoreText?: string;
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
  popularVote?: {
    showVoteOnDisplay: boolean;
    awardTitle: string;
    standings: VoteStanding[];
  };
  announcement?: AwardAnnouncement;
  subAwards?: SubAwardItem[];
  updatedAt: string;
}

export interface AuthSession {
  role: 'admin' | 'judge';
  pin: string;
  judgeId?: string;
  name: string;
  judgeRole?: string;
}
