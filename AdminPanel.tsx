import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Heart,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mic2,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AdminDashboardData,
  compressImageToDataUrl,
  getAppsScriptUrl,
  JudgeDashboardData,
  normalizePhotoUrl,
  saveAppsScriptUrl,
  singingApi,
} from './api';
import type {
  AuthSession,
  Contestant,
  ContestantStatus,
  Criterion,
  DisplayMode,
  Judge,
  SubAwardItem,
  VoteCoupon,
  VoteMode,
  VoteStanding,
  VoteTopupRequest,
} from './types';
import './AdminPanel.css';

type AdminTab = 'overview' | 'queue' | 'contestants' | 'scores' | 'results' | 'vote' | 'settings';

export function AdminPanel({
  initialApiUrl,
  defaultRole = 'admin',
  lockRole = false,
}: {
  initialApiUrl?: string;
  defaultRole?: 'admin' | 'judge';
  lockRole?: boolean;
}) {
  const [apiUrl, setApiUrl] = useState(() => getAppsScriptUrl(initialApiUrl));
  const [urlInput, setUrlInput] = useState(() => getAppsScriptUrl(initialApiUrl));
  const [session, setSession] = useState<AuthSession | null>(null);

  // Login form state
  const [loginRole, setLoginRole] = useState<'admin' | 'judge'>(defaultRole);
  const [judgeIdInput, setJudgeIdInput] = useState(() => {
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search).get('judge');
      if (q) return q.trim().toUpperCase();
    }
    return 'J001';
  });
  const [pinInput, setPinInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Dashboards state
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [adminData, setAdminData] = useState<AdminDashboardData | null>(null);
  const [judgeData, setJudgeData] = useState<JudgeDashboardData | null>(null);
  const [selectedRound, setSelectedRound] = useState<string>('');

  // Forms
  const [editingContestant, setEditingContestant] = useState<Partial<Contestant> | null>(null);
  const [editingJudge, setEditingJudge] = useState<Partial<Judge> | null>(null);
  const [scoreTarget, setScoreTarget] = useState<{ contestantId: string; judgeId: string }>({
    contestantId: '',
    judgeId: '',
  });
  const [subScoresDraft, setSubScoresDraft] = useState<Record<string, number>>({});
  const [eventForm, setEventForm] = useState({
    showName: '',
    showSubtitle: '',
    edition: '',
    roundName: '',
    tickerText: '',
  });
  const [criteriaDraft, setCriteriaDraft] = useState<Criterion[]>([]);
  const [voteAdmin, setVoteAdmin] = useState<{
    standings: VoteStanding[];
    coupons: VoteCoupon[];
    topups: VoteTopupRequest[];
  } | null>(null);
  const [voteConfig, setVoteConfig] = useState({
    voteEnabled: true,
    voteMode: 'both' as VoteMode,
    showVoteOnDisplay: false,
    awardTitle: 'รางวัลขวัญใจมหาชน',
    bankName: '',
    bankAccountNo: '',
    bankAccountName: '',
    votePricePerPoint: 10,
  });
  const [couponGen, setCouponGen] = useState({ count: 10, points: 1, note: 'ขายหน้างาน' });
  const [manualVote, setManualVote] = useState({ contestantId: '', points: 1, note: 'คะแนนหน้างาน' });
  const [selectedPromoteIds, setSelectedPromoteIds] = useState<string[]>([]);
  const [promoteTargetRound, setPromoteTargetRound] = useState('2');
  const [resetIncludeVotes, setResetIncludeVotes] = useState(true);
  const [customAward, setCustomAward] = useState({ title: 'รางวัลพิเศษยอดเยี่ยม', contestantId: '', scoreText: '' });
  const [subAwards, setSubAwards] = useState<SubAwardItem[]>([]);
  const [autoAddSubAward, setAutoAddSubAward] = useState(true);
  const [newSubAward, setNewSubAward] = useState({ title: '', contestantId: '', scoreText: '' });

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ text, type });
    window.setTimeout(() => setToast(null), 3500);
  };

  const refreshData = useCallback(async () => {
    if (!apiUrl || !session) return;
    setLoading(true);
    try {
      if (session.role === 'admin') {
        const data = await singingApi.getAdminData(apiUrl, session, selectedRound || undefined);
        setAdminData(data);
        setEventForm({
          showName: String(data.settings.showName ?? ''),
          showSubtitle: String(data.settings.showSubtitle ?? ''),
          edition: String(data.settings.edition ?? ''),
          roundName: String(data.settings.roundName ?? ''),
          tickerText: String(data.settings.tickerText ?? ''),
        });
        setCriteriaDraft(data.criteria || []);
        try {
          const parsed = JSON.parse(String(data.settings.subAwardsJson || '[]'));
          setSubAwards(Array.isArray(parsed) ? parsed : []);
        } catch {
          setSubAwards([]);
        }
        setVoteConfig({
          voteEnabled: String(data.settings.voteEnabled ?? 'true').toLowerCase() !== 'false',
          voteMode: (String(data.settings.voteMode || 'both') as VoteMode) || 'both',
          showVoteOnDisplay: String(data.settings.showVoteOnDisplay ?? 'false').toLowerCase() === 'true',
          awardTitle: String(data.settings.awardTitle || 'รางวัลขวัญใจมหาชน'),
          bankName: String(data.settings.bankName || ''),
          bankAccountNo: String(data.settings.bankAccountNo || ''),
          bankAccountName: String(data.settings.bankAccountName || ''),
          votePricePerPoint: Number(data.settings.votePricePerPoint || 10),
        });
        singingApi.getVoteAdminData(apiUrl, session).then(setVoteAdmin).catch(() => {});
        setSelectedPromoteIds([]);
        if (!selectedRound) {
          setSelectedRound(data.round);
          setPromoteTargetRound(String(Math.min(3, Number(data.round || 1) + 1)));
        }
      } else {
        const data = await singingApi.getJudgeData(apiUrl, session, selectedRound || undefined);
        setJudgeData(data);
        setSelectedPromoteIds([]);
        if (!selectedRound) {
          setSelectedRound(data.round);
          setPromoteTargetRound(String(Math.min(3, Number(data.round || 1) + 1)));
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'โหลดข้อมูลไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  }, [apiUrl, session, selectedRound]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    saveAppsScriptUrl(urlInput);
    setApiUrl(urlInput.trim());
    showToast('บันทึก URL ของ Apps Script แล้ว');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiUrl) {
      setAuthError('กรุณาตั้งค่า Apps Script Web App URL ด้านบนก่อน');
      return;
    }
    setAuthError('');
    setLoading(true);
    try {
      const auth = await singingApi.login(
        apiUrl,
        loginRole,
        pinInput,
        loginRole === 'judge' ? judgeIdInput.trim() : undefined
      );
      setSession(auth);
      setPinInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setSession(null);
    setAdminData(null);
    setJudgeData(null);
    setSelectedRound('');
  };

  // Pre-fill subScoresDraft when scoreTarget changes
  useEffect(() => {
    if (!scoreTarget.contestantId) return;
    if (session?.role === 'admin' && adminData) {
      const existing = adminData.scores.find(
        s => s.contestantId === scoreTarget.contestantId && s.judgeId === scoreTarget.judgeId
      );
      const draft: Record<string, number> = {};
      adminData.criteria.forEach(c => {
        draft[c.id] = existing?.subScores?.[c.id] ?? 0;
      });
      setSubScoresDraft(draft);
    } else if (session?.role === 'judge' && judgeData) {
      const existing = judgeData.myScores.find(s => s.contestantId === scoreTarget.contestantId);
      const draft: Record<string, number> = {};
      judgeData.criteria.forEach(c => {
        draft[c.id] = existing?.subScores?.[c.id] ?? 0;
      });
      setSubScoresDraft(draft);
    }
  }, [scoreTarget, adminData, judgeData, session?.role]);

  // ==========================================
  // RENDER: LOGIN SCREEN
  // ==========================================
  if (!session) {
    return (
      <div className="admin-shell">
        <div className="admin-login-card">
          <div className="login-brand">
            <div className="login-logo"><Mic2 size={24} /></div>
            <div>
              <h1>{lockRole && loginRole === 'judge' ? 'ระบบให้คะแนนสำหรับกรรมการ' : 'ระบบจัดการประกวดร้องเพลง'}</h1>
              <p>{lockRole && loginRole === 'judge' ? 'Judge Scoring Portal' : lockRole ? 'Admin Console' : 'Admin & Judge Portal'}</p>
            </div>
          </div>

          {!lockRole && (
            <form className="url-config-box" onSubmit={handleSaveUrl}>
              <label>Apps Script Web App URL</label>
              <div className="url-row">
                <input
                  type="url"
                  placeholder="https://script.google.com/macros/s/.../exec"
                  value={urlInput}
                  onChange={e => setUrlInput(e.target.value)}
                  required
                />
                <button type="submit" className="btn-secondary">บันทึก URL</button>
              </div>
            </form>
          )}

          <form className="login-form" onSubmit={handleLogin}>
            {!lockRole && (
              <div className="role-switcher">
                <button
                  type="button"
                  className={loginRole === 'admin' ? 'active' : ''}
                  onClick={() => setLoginRole('admin')}
                >
                  <ShieldCheck size={16} /> ผู้ดูแลระบบ (Admin)
                </button>
                <button
                  type="button"
                  className={loginRole === 'judge' ? 'active' : ''}
                  onClick={() => setLoginRole('judge')}
                >
                  <UserCheck size={16} /> กรรมการ (Judge)
                </button>
              </div>
            )}

            {loginRole === 'judge' && (
              <div className="form-field">
                <label>รหัสกรรมการ (Judge ID)</label>
                <input
                  type="text"
                  placeholder="เช่น J001"
                  value={judgeIdInput}
                  onChange={e => setJudgeIdInput(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="form-field">
              <label>รหัส PIN</label>
              <div className="input-with-icon">
                <KeyRound size={16} />
                <input
                  type="password"
                  placeholder={loginRole === 'admin' ? 'ค่าเริ่มต้น: 9999' : 'กรอก PIN ของกรรมการ'}
                  value={pinInput}
                  onChange={e => setPinInput(e.target.value)}
                  required
                />
              </div>
            </div>

            {authError && <div className="form-error">{authError}</div>}

            <button type="submit" className="btn-primary btn-full" disabled={loading}>
              {loading ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
            </button>
          </form>
        </div>
        {toast && <div className={`admin-toast ${toast.type}`}>{toast.text}</div>}
      </div>
    );
  }

  // ==========================================
  // RENDER: JUDGE PORTAL
  // ==========================================
  if (session.role === 'judge') {
    const contestants = judgeData?.contestants ?? [];
    const criteria = judgeData?.criteria ?? [];
    const myScores = judgeData?.myScores ?? [];
    const selectedContestant = contestants.find(c => c.id === scoreTarget.contestantId) ?? null;
    const totalDraft = criteria.reduce((sum, c) => sum + Number(subScoresDraft[c.id] || 0), 0);
    const maxTotal = criteria.reduce((sum, c) => sum + Number(c.maxScore || 0), 0);

    const handleJudgeSaveScore = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedContestant) return;
      setLoading(true);
      try {
        await singingApi.saveScore(apiUrl, session, {
          contestantId: selectedContestant.id,
          round: judgeData?.round,
          subScores: subScoresDraft,
        });
        showToast(`บันทึกคะแนน ${selectedContestant.name} เรียบร้อย (${totalDraft} คะแนน)`);
        await refreshData();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'บันทึกคะแนนไม่สำเร็จ', 'err');
      } finally {
        setLoading(false);
      }
    };

    return (
      <div className="admin-shell">
        <header className="admin-topbar">
          <div className="topbar-left">
            <UserCheck size={20} />
            <div>
              <strong>{session.name}</strong>
              <span>{session.judgeRole || 'JUDGE'} · {judgeData?.settings?.roundName || `รอบที่ ${judgeData?.round || 1}`}</span>
            </div>
          </div>
          <div className="topbar-actions">
            <button type="button" className="btn-secondary" onClick={refreshData} disabled={loading}>
              <RefreshCw size={15} /> รีเฟรช
            </button>
            <button type="button" className="btn-ghost" onClick={handleLogout}>
              <LogOut size={15} /> ออก
            </button>
          </div>
        </header>

        <div className="judge-layout">
          <section className="panel-card">
            <h2>เลือกผู้เข้าแข่งขันเพื่อให้คะแนน</h2>
            <div className="contestant-pick-list">
              {contestants.map(c => {
                const scored = myScores.find(s => s.contestantId === c.id);
                const isSelected = scoreTarget.contestantId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`pick-item ${isSelected ? 'selected' : ''} status-${c.status}`}
                    onClick={() => setScoreTarget({ contestantId: c.id, judgeId: session.judgeId || '' })}
                  >
                    <span className="pick-no">#{c.no}</span>
                    <div className="pick-info">
                      <b>{c.name}</b>
                      <small>{c.song} — {c.artist}</small>
                    </div>
                    <div className="pick-meta">
                      {c.status === 'live' && <span className="badge-live">กำลังแสดง</span>}
                      {scored ? (
                        <span className="badge-done"><CheckCircle2 size={13} /> {scored.totalScore}</span>
                      ) : (
                        <span className="badge-wait">รอให้คะแนน</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel-card">
            {selectedContestant ? (
              <form onSubmit={handleJudgeSaveScore} className="score-entry-form">
                <div className="score-header">
                  <div>
                    <span className="eyebrow-tag">หมายเลข {selectedContestant.no}</span>
                    <h2>{selectedContestant.name}</h2>
                    <p>{selectedContestant.song} — {selectedContestant.artist}</p>
                  </div>
                  <div className="score-total-box">
                    <span>รวม</span>
                    <strong>{totalDraft}</strong>
                    <small>/ {maxTotal}</small>
                  </div>
                </div>

                <div className="criteria-inputs">
                  {criteria.map(cr => (
                    <div key={cr.id} className="criterion-row">
                      <div className="criterion-label">
                        <b>{cr.name}</b>
                        <span>เต็ม {cr.maxScore}</span>
                      </div>
                      <div className="criterion-controls">
                        <input
                          type="range"
                          min={0}
                          max={cr.maxScore}
                          step={0.5}
                          value={subScoresDraft[cr.id] ?? 0}
                          onChange={e =>
                            setSubScoresDraft(prev => ({ ...prev, [cr.id]: Number(e.target.value) }))
                          }
                        />
                        <input
                          type="number"
                          min={0}
                          max={cr.maxScore}
                          step={0.5}
                          value={subScoresDraft[cr.id] ?? 0}
                          onChange={e =>
                            setSubScoresDraft(prev => ({ ...prev, [cr.id]: Number(e.target.value) }))
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <button type="submit" className="btn-primary btn-full" disabled={loading}>
                  <Save size={16} /> บันทึกคะแนน
                </button>
              </form>
            ) : (
              <div className="empty-state">
                <Award size={36} />
                <p>เลือกผู้เข้าแข่งขันจากรายการด้านซ้ายเพื่อเริ่มให้คะแนน</p>
              </div>
            )}
          </section>
        </div>

        {toast && <div className={`admin-toast ${toast.type}`}>{toast.text}</div>}
      </div>
    );
  }

  // ==========================================
  // RENDER: ADMIN PORTAL
  // ==========================================
  const roundContestants = (adminData?.contestants ?? []).filter(
    c => String(c.round) === String(selectedRound || adminData?.round)
  );
  const activeJudges = (adminData?.judges ?? []).filter(j => j.active);
  const liveContestant = roundContestants.find(c => c.status === 'live');
  const nextWaiting = roundContestants.find(c => c.status === 'waiting');

  const handleSetStatus = async (id: string, status: ContestantStatus) => {
    setLoading(true);
    try {
      await singingApi.updateContestantStatus(apiUrl, session, id, status);
      showToast('อัปเดตสถานะผู้เข้าแข่งขันแล้ว');
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveContestant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContestant) return;
    setLoading(true);
    try {
      await singingApi.saveContestant(apiUrl, session, {
        ...editingContestant,
        round: editingContestant.round || selectedRound || adminData?.round || '1',
      });
      setEditingContestant(null);
      showToast('บันทึกข้อมูลผู้เข้าแข่งขันแล้ว');
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteContestant = async (id: string) => {
    if (!window.confirm('ต้องการลบผู้เข้าแข่งขันนี้และคะแนนที่เกี่ยวข้องหรือไม่?')) return;
    setLoading(true);
    try {
      await singingApi.deleteContestant(apiUrl, session, id);
      showToast('ลบผู้เข้าแข่งขันแล้ว');
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ลบไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveJudge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJudge) return;
    setLoading(true);
    try {
      await singingApi.saveJudge(apiUrl, session, editingJudge);
      setEditingJudge(null);
      showToast('บันทึกข้อมูลกรรมการแล้ว');
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoreTarget.contestantId || !scoreTarget.judgeId) return;
    setLoading(true);
    try {
      await singingApi.saveScore(apiUrl, session, {
        contestantId: scoreTarget.contestantId,
        judgeId: scoreTarget.judgeId,
        round: selectedRound || adminData?.round,
        subScores: subScoresDraft,
      });
      showToast('บันทึกคะแนนเรียบร้อย');
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'บันทึกคะแนนไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateDisplayMode = async (displayMode: DisplayMode) => {
    setLoading(true);
    try {
      await singingApi.updateSettings(apiUrl, session, { displayMode });
      showToast('อัปเดตโหมดจอแสดงผลแล้ว');
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'อัปเดตไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateRound = async (newRound: string, roundName: string) => {
    setLoading(true);
    try {
      await singingApi.updateSettings(apiUrl, session, { currentRound: newRound, roundName });
      setSelectedRound(newRound);
      showToast(`เปลี่ยนเป็น ${roundName} (รอบที่ ${newRound})`);
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'เปลี่ยนรอบไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  const saveSubAwardsList = async (nextList: SubAwardItem[], toastMsg?: string) => {
    setLoading(true);
    try {
      await singingApi.updateSettings(apiUrl, session, {
        subAwardsJson: JSON.stringify(nextList),
      });
      setSubAwards(nextList);
      if (toastMsg) showToast(toastMsg);
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'บันทึกรายการรางวัลย่อยไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  const triggerAnnouncement = async (opts: {
    mode: 'none' | 'suspense' | 'winner' | 'popular' | 'custom';
    title: string;
    contestantId?: string;
    scoreText?: string;
  }) => {
    setLoading(true);
    try {
      let nextSubAwards = subAwards;
      if (autoAddSubAward && opts.mode !== 'none' && opts.mode !== 'suspense' && opts.contestantId) {
        const c = (adminData?.contestants ?? []).find(x => x.id === opts.contestantId);
        const item: SubAwardItem = {
          id: 'SA-' + Date.now(),
          title: opts.title,
          contestantId: opts.contestantId,
          no: c?.no || '',
          name: c?.name || '',
          scoreText: opts.scoreText || '',
        };
        const filtered = subAwards.filter(s => s.title !== opts.title);
        nextSubAwards = [...filtered, item];
      }

      await singingApi.updateSettings(apiUrl, session, {
        announcementMode: opts.mode,
        announcementTitle: opts.title,
        announcementContestantId: opts.contestantId || '',
        announcementScoreText: opts.scoreText || '',
        subAwardsJson: JSON.stringify(nextSubAwards),
      });
      setSubAwards(nextSubAwards);
      showToast(
        opts.mode === 'none'
          ? 'ปิดหน้าประกาศรางวัลบนจอ TV แล้ว'
          : `ส่ง "${opts.title}" ขึ้นจอ TV แล้ว`
      );
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'อัปเดตหน้าจอ TV ไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEventSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!String(eventForm.showName ?? '').trim()) {
      showToast('กรุณาระบุชื่องาน', 'err');
      return;
    }
    setLoading(true);
    try {
      await singingApi.updateSettings(apiUrl, session, {
        showName: String(eventForm.showName ?? '').trim(),
        showSubtitle: String(eventForm.showSubtitle ?? '').trim(),
        edition: String(eventForm.edition ?? '').trim(),
        roundName: String(eventForm.roundName ?? '').trim(),
        tickerText: String(eventForm.tickerText ?? '').trim(),
      });
      showToast('บันทึกชื่องานและข้อความบนจอแล้ว');
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  const handleAddCriterion = () => {
    const nextNum = criteriaDraft.length + 1;
    setCriteriaDraft(prev => [
      ...prev,
      {
        id: `CR${String(Date.now()).slice(-4)}${nextNum}`,
        name: '',
        maxScore: 10,
        order: nextNum,
      },
    ]);
  };

  const handleRemoveCriterion = (index: number) => {
    if (criteriaDraft.length <= 1) {
      showToast('ต้องมีเกณฑ์การให้คะแนนอย่างน้อย 1 ข้อ', 'err');
      return;
    }
    setCriteriaDraft(prev => prev.filter((_, i) => i !== index));
  };

  const handleSaveCriteria = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = criteriaDraft.map((c, idx) => ({
      ...c,
      name: c.name.trim(),
      maxScore: Number(c.maxScore),
      order: idx + 1,
    }));
    if (cleaned.some(c => !c.name || isNaN(c.maxScore) || c.maxScore <= 0)) {
      showToast('กรุณากรอกชื่อเกณฑ์และคะแนนเต็ม (> 0) ให้ครบทุกข้อ', 'err');
      return;
    }
    setLoading(true);
    try {
      await singingApi.saveCriteria(apiUrl, session, cleaned);
      showToast('บันทึกเกณฑ์การให้คะแนนเรียบร้อย');
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'บันทึกเกณฑ์คะแนนไม่สำเร็จ', 'err');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="topbar-left">
          <Mic2 size={20} />
          <div>
            <strong>{adminData?.settings.showName || 'เสียงใหม่'} — Admin Console</strong>
            <span>
              รอบปัจจุบัน: {adminData?.settings.roundName || `รอบที่ ${adminData?.settings.currentRound || 1}`} · กรรมการใช้งาน {activeJudges.length} ท่าน
            </span>
          </div>
        </div>
        <div className="topbar-actions">
          <select
            className="round-select"
            value={selectedRound}
            onChange={e => setSelectedRound(e.target.value)}
          >
            <option value="1">ดูข้อมูลรอบที่ 1 (คัดเลือก)</option>
            <option value="2">ดูข้อมูลรอบที่ 2 (รอบรองฯ)</option>
            <option value="3">ดูข้อมูลรอบที่ 3 (ชิงชนะเลิศ)</option>
          </select>
          <button type="button" className="btn-secondary" onClick={refreshData} disabled={loading}>
            <RefreshCw size={15} /> รีเฟรช
          </button>
          <button type="button" className="btn-ghost" onClick={handleLogout}>
            <LogOut size={15} /> ออกจากระบบ
          </button>
        </div>
      </header>

      <nav className="admin-nav">
        <button className={adminTab === 'overview' ? 'active' : ''} onClick={() => setAdminTab('overview')}>
          <LayoutDashboard size={16} /> ภาพรวม
        </button>
        <button className={adminTab === 'queue' ? 'active' : ''} onClick={() => setAdminTab('queue')}>
          <Play size={16} /> คิวเวที
        </button>
        <button className={adminTab === 'contestants' ? 'active' : ''} onClick={() => setAdminTab('contestants')}>
          <Users size={16} /> ผู้เข้าแข่งขัน &amp; กรรมการ
        </button>
        <button className={adminTab === 'scores' ? 'active' : ''} onClick={() => setAdminTab('scores')}>
          <ClipboardList size={16} /> กรอกคะแนน
        </button>
        <button className={adminTab === 'results' ? 'active' : ''} onClick={() => setAdminTab('results')}>
          <Trophy size={16} /> ผลการแข่งขัน
        </button>
        <button className={adminTab === 'vote' ? 'active' : ''} onClick={() => setAdminTab('vote')}>
          <Heart size={16} /> โหวต &amp; ขวัญใจ
        </button>
        <button className={adminTab === 'settings' ? 'active' : ''} onClick={() => setAdminTab('settings')}>
          <Monitor size={16} /> ควบคุมจอ &amp; ตั้งค่า
        </button>
      </nav>

      <main className="admin-content">
        {adminData?.settings.announcementMode && adminData.settings.announcementMode !== 'none' && (
          <div
            className="url-config-box"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              borderColor: '#f59e0b',
              background: 'rgba(245, 158, 11, 0.14)',
              marginBottom: 16,
            }}
          >
            <div>
              <b style={{ color: '#fbbf24' }}>🏆 กำลังแสดงหน้าประกาศรางวัลบนจอ TV:</b>{' '}
              <span>{adminData.settings.announcementTitle || adminData.settings.announcementMode}</span>
            </div>
            <button
              type="button"
              className="btn-sm btn-danger"
              style={{ padding: '7px 14px' }}
              onClick={() => triggerAnnouncement({ mode: 'none', title: '' })}
            >
              ปิดหน้าประกาศ (กลับสู่หน้าเวทีปกติ)
            </button>
          </div>
        )}

        {/* 1. OVERVIEW */}
        {adminTab === 'overview' && (
          <>
            <div className="overview-grid">
              <div className="stat-card">
                <span>รอบที่กำลังแข่งขัน</span>
                <strong>{adminData?.settings.roundName || `รอบที่ ${adminData?.settings.currentRound}`}</strong>
                <small>รอบ {adminData?.settings.currentRound} / {adminData?.settings.totalRounds || 3}</small>
              </div>
              <div className="stat-card">
                <span>ผู้เข้าแข่งขันในรอบนี้</span>
                <strong>{roundContestants.length} คน</strong>
                <small>แสดงแล้ว {roundContestants.filter(c => c.status === 'done').length} · รอคิว {roundContestants.filter(c => c.status === 'waiting').length}</small>
              </div>
              <div className="stat-card">
                <span>กำลังอยู่บนเวที</span>
                <strong>{liveContestant ? `#${liveContestant.no} ${liveContestant.name}` : 'ยังไม่มี'}</strong>
                <small>{liveContestant ? liveContestant.song : 'ไปที่แท็บ "คิวเวที" เพื่อเรียกขึ้นเวที'}</small>
              </div>
              <div className="stat-card">
                <span>สถานะจอแสดงผล</span>
                <strong>
                  {adminData?.settings.displayMode === 'auto'
                    ? 'อัตโนมัติ (ครบทุกท่าน)'
                    : adminData?.settings.displayMode === 'force_show'
                    ? 'บังคับแสดงคะแนน'
                    : 'ซ่อนคะแนน'}
                </strong>
                <small>กรรมการเปิดใช้งาน {activeJudges.length} ท่าน</small>
              </div>
            </div>

            <div className="panel-card" style={{ marginTop: 16 }}>
              <h2>ลิงก์สำหรับเปิดใช้งานแยกตามหน้าที่</h2>
              <div className="overview-grid" style={{ marginTop: 12 }}>
                {[
                  { label: 'หน้าจอแสดงผลสด (TV / โปรเจกเตอร์)', path: '/' },
                  { label: 'แบบฟอร์มสมัครเข้าประกวด (ผู้สมัคร)', path: '/register' },
                  { label: 'หน้าโหวตขวัญใจ (ผู้ชม)', path: '/vote' },
                  { label: 'หน้าให้คะแนน (กรรมการ)', path: '/judge' },
                  { label: 'หน้าจัดการระบบ (Admin)', path: '/admin' },
                ].map(item => {
                  const fullUrl =
                    typeof window !== 'undefined' ? `${window.location.origin}${item.path}` : item.path;
                  return (
                    <div key={item.path} className="stat-card">
                      <span>{item.label}</span>
                      <small style={{ display: 'block', wordBreak: 'break-all', margin: '6px 0 10px', color: '#cbd5e1' }}>
                        {fullUrl}
                      </small>
                      <button
                        type="button"
                        className="btn-sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(fullUrl);
                          showToast(`คัดลอกลิงก์ ${item.path} แล้ว`);
                        }}
                      >
                        คัดลอกลิงก์
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* 2. STAGE QUEUE */}
        {adminTab === 'queue' && (
          <div className="panel-card">
            <div className="card-head">
              <div>
                <h2>จัดการคิวเวที (รอบที่ {selectedRound})</h2>
                <p>กด "ขึ้นเวที (LIVE)" เพื่อสลับผู้เข้าแข่งขันปัจจุบันบนหน้าจอแสดงผล</p>
              </div>
              {nextWaiting && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleSetStatus(nextWaiting.id, 'live')}
                  disabled={loading}
                >
                  <Play size={15} /> เรียกคนถัดไป: #{nextWaiting.no} {nextWaiting.name}
                </button>
              )}
            </div>

            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>ลำดับ</th>
                    <th>หมายเลข</th>
                    <th>ชื่อผู้เข้าแข่งขัน</th>
                    <th>เพลง / ศิลปิน</th>
                    <th>สถานะ</th>
                    <th>จัดการคิว</th>
                  </tr>
                </thead>
                <tbody>
                  {roundContestants.map(c => (
                    <tr key={c.id} className={c.status === 'live' ? 'row-live' : ''}>
                      <td>{c.order}</td>
                      <td>#{c.no}</td>
                      <td><b>{c.name}</b></td>
                      <td>{c.song} <small>({c.artist})</small></td>
                      <td>
                        <span className={`status-pill ${c.status}`}>
                          {c.status === 'live' ? 'กำลังแสดง' : c.status === 'done' ? 'จบแล้ว' : 'รอขึ้นเวที'}
                        </span>
                      </td>
                      <td className="action-cell">
                        <button type="button" className="btn-sm btn-live" onClick={() => handleSetStatus(c.id, 'live')}>
                          ขึ้นเวที
                        </button>
                        <button type="button" className="btn-sm" onClick={() => handleSetStatus(c.id, 'done')}>
                          จบการแสดง
                        </button>
                        <button type="button" className="btn-sm" onClick={() => handleSetStatus(c.id, 'waiting')}>
                          รอคิว
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. CONTESTANTS & JUDGES */}
        {adminTab === 'contestants' && (
          <div className="two-col-grid">
            <div className="panel-card">
              <div className="card-head">
                <h2>ผู้เข้าแข่งขัน (รอบที่ {selectedRound})</h2>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() =>
                    setEditingContestant({
                      no: String(roundContestants.length + 1).padStart(2, '0'),
                      name: '',
                      song: '',
                      artist: '',
                      round: selectedRound,
                      order: roundContestants.length + 1,
                      status: 'waiting',
                    })
                  }
                >
                  <Plus size={15} /> เพิ่มผู้เข้าแข่งขัน
                </button>
              </div>

              {editingContestant && (
                <form className="inline-form" onSubmit={handleSaveContestant}>
                  <input
                    placeholder="หมายเลข (เช่น 06)"
                    value={editingContestant.no || ''}
                    onChange={e => setEditingContestant({ ...editingContestant, no: e.target.value })}
                    required
                  />
                  <input
                    placeholder="ชื่อ-นามสกุล"
                    value={editingContestant.name || ''}
                    onChange={e => setEditingContestant({ ...editingContestant, name: e.target.value })}
                    required
                  />
                  <input
                    placeholder="ชื่อเพลง"
                    value={editingContestant.song || ''}
                    onChange={e => setEditingContestant({ ...editingContestant, song: e.target.value })}
                  />
                  <input
                    placeholder="ศิลปิน"
                    value={editingContestant.artist || ''}
                    onChange={e => setEditingContestant({ ...editingContestant, artist: e.target.value })}
                  />
                  <input
                    type="tel"
                    placeholder="เบอร์โทรติดต่อ"
                    value={editingContestant.phone || ''}
                    onChange={e => setEditingContestant({ ...editingContestant, phone: e.target.value })}
                  />
                  <div className="photo-upload-box">
                    <div className="photo-upload-controls">
                      <input
                        placeholder="วางลิงก์รูปภาพ (URL / Google Drive) หรืออัปโหลดไฟล์ด้านขวา"
                        value={editingContestant.photoUrl || ''}
                        onChange={e => setEditingContestant({ ...editingContestant, photoUrl: e.target.value })}
                      />
                      <label className="btn-secondary upload-btn">
                        เลือกรูปจากเครื่อง
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={async e => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const dataUrl = await compressImageToDataUrl(file);
                              setEditingContestant(prev => (prev ? { ...prev, photoUrl: dataUrl } : prev));
                              showToast('ย่อและเตรียมรูปภาพเรียบร้อย กด "บันทึก" เพื่ออัปเดต');
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'อัปโหลดรูปไม่สำเร็จ', 'err');
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    {editingContestant.photoUrl && (
                      <div className="photo-preview-row">
                        <img
                          src={normalizePhotoUrl(editingContestant.photoUrl)}
                          alt="ตัวอย่างรูปผู้เข้าแข่งขัน"
                        />
                        <button
                          type="button"
                          className="btn-sm btn-danger"
                          onClick={() => setEditingContestant({ ...editingContestant, photoUrl: '' })}
                        >
                          ลบรูป
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type="number"
                    placeholder="ลำดับขึ้นเวที"
                    value={editingContestant.order ?? 1}
                    onChange={e => setEditingContestant({ ...editingContestant, order: Number(e.target.value) })}
                  />
                  <div className="inline-form-actions">
                    <button type="submit" className="btn-primary">บันทึก</button>
                    <button type="button" className="btn-ghost" onClick={() => setEditingContestant(null)}>ยกเลิก</button>
                  </div>
                </form>
              )}

              <div className="table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>ชื่อ</th>
                      <th>เพลง</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {roundContestants.map(c => (
                      <tr key={c.id}>
                        <td>{c.no}</td>
                        <td>
                          <div className="contestant-name-cell">
                            {c.photoUrl && (
                              <img
                                className="admin-thumb"
                                src={normalizePhotoUrl(c.photoUrl)}
                                alt={c.name}
                              />
                            )}
                            <div>
                              <b>{c.name}</b>
                              {c.phone && <small style={{ display: 'block', color: '#94a3b8' }}>{c.phone}</small>}
                            </div>
                          </div>
                        </td>
                        <td>{c.song}</td>
                        <td className="action-cell">
                          <button type="button" className="btn-sm" onClick={() => setEditingContestant(c)}>แก้ไข</button>
                          {Number(selectedRound || 1) < 3 && (
                            <button
                              type="button"
                              className="btn-sm"
                              onClick={async () => {
                                const nextR = String(Number(selectedRound || 1) + 1);
                                setLoading(true);
                                try {
                                  const res = await singingApi.promoteContestants(apiUrl, session, {
                                    contestantIds: [c.id],
                                    targetRound: nextR,
                                  });
                                  showToast(
                                    res.promotedCount > 0
                                      ? `ส่ง ${c.name} เข้ารอบที่ ${nextR} แล้ว`
                                      : `${c.name} อยู่ในรอบที่ ${nextR} แล้ว`
                                  );
                                  await refreshData();
                                } catch (err) {
                                  showToast(err instanceof Error ? err.message : 'ส่งเข้ารอบไม่สำเร็จ', 'err');
                                } finally {
                                  setLoading(false);
                                }
                              }}
                            >
                              เข้ารอบ {Number(selectedRound || 1) + 1}
                            </button>
                          )}
                          <button type="button" className="btn-sm btn-danger" onClick={() => handleDeleteContestant(c.id)}>
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="panel-card">
              <div className="card-head">
                <h2>รายชื่อกรรมการ (ปรับเพิ่ม/ลดได้)</h2>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setEditingJudge({ name: '', role: 'JUDGE', pin: '1234', active: true })}
                >
                  <Plus size={15} /> เพิ่มกรรมการ
                </button>
              </div>

              {editingJudge && (
                <form className="inline-form" onSubmit={handleSaveJudge}>
                  <input
                    placeholder="ชื่อกรรมการ"
                    value={editingJudge.name || ''}
                    onChange={e => setEditingJudge({ ...editingJudge, name: e.target.value })}
                    required
                  />
                  <input
                    placeholder="บทบาท (เช่น VOCAL COACH)"
                    value={editingJudge.role || ''}
                    onChange={e => setEditingJudge({ ...editingJudge, role: e.target.value })}
                  />
                  <input
                    placeholder="PIN สำหรับล็อกอิน"
                    value={editingJudge.pin || ''}
                    onChange={e => setEditingJudge({ ...editingJudge, pin: e.target.value })}
                    required
                  />
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={editingJudge.active !== false}
                      onChange={e => setEditingJudge({ ...editingJudge, active: e.target.checked })}
                    />
                    เปิดใช้งานในรอบนี้
                  </label>
                  <div className="inline-form-actions">
                    <button type="submit" className="btn-primary">บันทึก</button>
                    <button type="button" className="btn-ghost" onClick={() => setEditingJudge(null)}>ยกเลิก</button>
                  </div>
                </form>
              )}

              <div className="table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>รหัส</th>
                      <th>ชื่อ</th>
                      <th>บทบาท</th>
                      <th>สถานะ</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {(adminData?.judges ?? []).map(j => (
                      <tr key={j.id}>
                        <td>{j.id}</td>
                        <td><b>{j.name}</b></td>
                        <td>{j.role}</td>
                        <td>{j.active ? 'ใช้งาน' : 'ปิด'}</td>
                        <td>
                          <button type="button" className="btn-sm" onClick={() => setEditingJudge(j)}>แก้ไข</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 4. SCORE ENTRY (ADMIN) */}
        {adminTab === 'scores' && (
          <div className="panel-card">
            <h2>กรอก / แก้ไขคะแนนแทนกรรมการ (รอบที่ {selectedRound})</h2>
            <form className="admin-score-box" onSubmit={handleAdminSaveScore}>
              <div className="two-col-grid">
                <div className="form-field">
                  <label>เลือกผู้เข้าแข่งขัน</label>
                  <select
                    value={scoreTarget.contestantId}
                    onChange={e => setScoreTarget(prev => ({ ...prev, contestantId: e.target.value }))}
                    required
                  >
                    <option value="">-- เลือกผู้เข้าแข่งขัน --</option>
                    {roundContestants.map(c => (
                      <option key={c.id} value={c.id}>#{c.no} {c.name} ({c.song})</option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label>เลือกกรรมการ</label>
                  <select
                    value={scoreTarget.judgeId}
                    onChange={e => setScoreTarget(prev => ({ ...prev, judgeId: e.target.value }))}
                    required
                  >
                    <option value="">-- เลือกกรรมการ --</option>
                    {activeJudges.map(j => (
                      <option key={j.id} value={j.id}>{j.id} — {j.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {scoreTarget.contestantId && scoreTarget.judgeId && (
                <div className="criteria-inputs">
                  {(adminData?.criteria ?? []).map(cr => (
                    <div key={cr.id} className="criterion-row">
                      <div className="criterion-label">
                        <b>{cr.name}</b>
                        <span>เต็ม {cr.maxScore}</span>
                      </div>
                      <div className="criterion-controls">
                        <input
                          type="number"
                          min={0}
                          max={cr.maxScore}
                          step={0.5}
                          value={subScoresDraft[cr.id] ?? 0}
                          onChange={e =>
                            setSubScoresDraft(prev => ({ ...prev, [cr.id]: Number(e.target.value) }))
                          }
                        />
                      </div>
                    </div>
                  ))}
                  <button type="submit" className="btn-primary" disabled={loading}>
                    <Save size={16} /> บันทึกคะแนน
                  </button>
                </div>
              )}
            </form>
          </div>
        )}

        {/* 5. RESULTS */}
        {adminTab === 'results' && (
          <div className="panel-card">
            <div className="card-head">
              <div>
                <h2>ผลการแข่งขัน (รอบที่ {selectedRound})</h2>
                <p>เรียงตามคะแนนรวม → คะแนนเกณฑ์หลัก (น้ำเสียง) → ลำดับขึ้นเวที</p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => singingApi.calculateResults(apiUrl, session, selectedRound).then(refreshData)}
              >
                <RefreshCw size={15} /> คำนวณผลใหม่
              </button>
            </div>

            <div className="url-config-box" style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                <label style={{ marginBottom: 0 }}>🏆 ประกาศผลรางวัลนักร้องขึ้นจอ TV ทันที</label>
                <label className="checkbox-inline" style={{ margin: 0, fontSize: '0.8rem' }}>
                  <input
                    type="checkbox"
                    checked={autoAddSubAward}
                    onChange={e => setAutoAddSubAward(e.target.checked)}
                  />
                  สะสมลงรายการข้างจออัตโนมัติ
                </label>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={loading}
                  onClick={() =>
                    triggerAnnouncement({
                      mode: 'suspense',
                      title: `ประกาศผล ${adminData?.settings.roundName || 'การแข่งขัน'}`,
                    })
                  }
                >
                  ✨ ลุ้นผล (เตรียมประกาศ...)
                </button>
                {(adminData?.results ?? [])[0] && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={loading}
                    onClick={() => {
                      const r = adminData!.results[0];
                      triggerAnnouncement({
                        mode: 'winner',
                        title: 'รางวัลชนะเลิศ อันดับ 1',
                        contestantId: r.contestantId,
                        scoreText: `${r.totalScore.toFixed(1)} คะแนน`,
                      });
                    }}
                  >
                    <Trophy size={14} /> ขึ้นจอ: ชนะเลิศอันดับ 1
                  </button>
                )}
                {(adminData?.results ?? [])[1] && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={loading}
                    onClick={() => {
                      const r = adminData!.results[1];
                      triggerAnnouncement({
                        mode: 'winner',
                        title: 'รางวัลรองชนะเลิศ อันดับ 1',
                        contestantId: r.contestantId,
                        scoreText: `${r.totalScore.toFixed(1)} คะแนน`,
                      });
                    }}
                  >
                    ขึ้นจอ: รองฯ อันดับ 1
                  </button>
                )}
                {(adminData?.results ?? [])[2] && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={loading}
                    onClick={() => {
                      const r = adminData!.results[2];
                      triggerAnnouncement({
                        mode: 'winner',
                        title: 'รางวัลรองชนะเลิศ อันดับ 2',
                        contestantId: r.contestantId,
                        scoreText: `${r.totalScore.toFixed(1)} คะแนน`,
                      });
                    }}
                  >
                    ขึ้นจอ: รองฯ อันดับ 2
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={loading}
                  onClick={() => triggerAnnouncement({ mode: 'none', title: '' })}
                >
                  ปิดหน้าประกาศ
                </button>
              </div>
            </div>

            <div className="url-config-box" style={{ marginBottom: 14 }}>
              <label>ส่งผู้เข้าแข่งขันเข้ารอบถัดไป (คัดลอกชื่อ, หมายเลข, รูปภาพ และเบอร์โทรอัตโนมัติ)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                {[3, 5, 10].map(n => (
                  <button
                    key={n}
                    type="button"
                    className="btn-sm"
                    onClick={() =>
                      setSelectedPromoteIds((adminData?.results ?? []).slice(0, n).map(r => r.contestantId))
                    }
                  >
                    เลือก Top {n}
                  </button>
                ))}
                <button type="button" className="btn-sm" onClick={() => setSelectedPromoteIds([])}>
                  ล้างที่เลือก
                </button>
                <select
                  className="round-select"
                  value={promoteTargetRound}
                  onChange={e => setPromoteTargetRound(e.target.value)}
                >
                  <option value="2">ส่งไปรอบที่ 2 (รอบรองฯ)</option>
                  <option value="3">ส่งไปรอบที่ 3 (ชิงชนะเลิศ)</option>
                </select>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={loading || selectedPromoteIds.length === 0}
                  onClick={async () => {
                    setLoading(true);
                    try {
                      const res = await singingApi.promoteContestants(apiUrl, session, {
                        contestantIds: selectedPromoteIds,
                        targetRound: promoteTargetRound,
                      });
                      showToast(
                        `ส่งเข้ารอบที่ ${res.targetRound} สำเร็จ ${res.promotedCount} คน` +
                          (res.skippedCount > 0 ? ` (ข้ามที่ซ้ำ ${res.skippedCount} คน)` : '')
                      );
                      setSelectedPromoteIds([]);
                      await refreshData();
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'ส่งเข้ารอบไม่สำเร็จ', 'err');
                    } finally {
                      setLoading(false);
                    }
                  }}
                >
                  ส่งเข้ารอบที่ {promoteTargetRound} ({selectedPromoteIds.length} คน)
                </button>
              </div>
            </div>

            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th style={{ width: 34 }}>เลือก</th>
                    <th>อันดับ</th>
                    <th>หมายเลข</th>
                    <th>ชื่อ</th>
                    <th>คะแนนรวม</th>
                    <th>เฉลี่ย</th>
                    <th>กรรมการที่ให้คะแนน</th>
                    <th>ประกาศขึ้นจอ</th>
                  </tr>
                </thead>
                <tbody>
                  {(adminData?.results ?? []).map(r => {
                    const checked = selectedPromoteIds.includes(r.contestantId);
                    return (
                      <tr key={r.contestantId}>
                        <td>
                          <input
                            type="checkbox"
                            style={{ width: 'auto' }}
                            checked={checked}
                            onChange={e => {
                              if (e.target.checked) {
                                setSelectedPromoteIds(prev => [...prev, r.contestantId]);
                              } else {
                                setSelectedPromoteIds(prev => prev.filter(id => id !== r.contestantId));
                              }
                            }}
                          />
                        </td>
                        <td><strong>{r.rank > 0 ? `#${r.rank}` : '—'}</strong></td>
                        <td>#{r.no}</td>
                        <td><b>{r.name}</b></td>
                        <td><strong>{r.totalScore.toFixed(1)}</strong></td>
                        <td>{r.averageScore.toFixed(2)}</td>
                        <td>
                          <span className={r.isComplete ? 'status-pill done' : 'status-pill waiting'}>
                            {r.scoredJudges} / {r.expectedJudges} ท่าน
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-sm"
                            onClick={() =>
                              triggerAnnouncement({
                                mode: 'winner',
                                title:
                                  r.rank === 1
                                    ? 'รางวัลชนะเลิศ อันดับ 1'
                                    : r.rank > 0
                                    ? `รางวัลอันดับที่ ${r.rank}`
                                    : 'ขอแสดงความยินดี',
                                contestantId: r.contestantId,
                                scoreText: `${r.totalScore.toFixed(1)} คะแนน`,
                              })
                            }
                          >
                            ประกาศบนจอ
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 6. POPULAR VOTE & COUPONS */}
        {adminTab === 'vote' && (
          <div className="two-col-grid">
            <div className="panel-card">
              <h2><Heart size={18} /> ตั้งค่ารางวัลขวัญใจ &amp; บัญชีรับโอน</h2>
              <form
                className="inline-form"
                onSubmit={async e => {
                  e.preventDefault();
                  setLoading(true);
                  try {
                    await singingApi.updateSettings(apiUrl, session, {
                      voteEnabled: String(voteConfig.voteEnabled),
                      voteMode: voteConfig.voteMode,
                      showVoteOnDisplay: String(voteConfig.showVoteOnDisplay),
                      awardTitle: voteConfig.awardTitle.trim(),
                      bankName: voteConfig.bankName.trim(),
                      bankAccountNo: voteConfig.bankAccountNo.trim(),
                      bankAccountName: voteConfig.bankAccountName.trim(),
                      votePricePerPoint: String(voteConfig.votePricePerPoint),
                    });
                    showToast('บันทึกการตั้งค่าโหวตและบัญชีธนาคารแล้ว');
                    await refreshData();
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'err');
                  } finally {
                    setLoading(false);
                  }
                }}
              >
                <div className="form-field">
                  <label>ชื่อรางวัลพิเศษ</label>
                  <input
                    value={voteConfig.awardTitle}
                    onChange={e => setVoteConfig({ ...voteConfig, awardTitle: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>รูปแบบการโหวต</label>
                  <select
                    value={voteConfig.voteMode}
                    onChange={e => setVoteConfig({ ...voteConfig, voteMode: e.target.value as VoteMode })}
                  >
                    <option value="both">ทั้งโหวตฟรี (1 สิทธิ์/เครื่อง) + รหัสคูปอง</option>
                    <option value="coupon">ใช้เฉพาะรหัสคูปองเท่านั้น</option>
                    <option value="free">โหวตฟรีเท่านั้น (1 สิทธิ์/เครื่อง)</option>
                  </select>
                </div>
                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={voteConfig.voteEnabled}
                    onChange={e => setVoteConfig({ ...voteConfig, voteEnabled: e.target.checked })}
                  />
                  เปิดรับโหวตในหน้า /vote
                </label>
                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={voteConfig.showVoteOnDisplay}
                    onChange={e => setVoteConfig({ ...voteConfig, showVoteOnDisplay: e.target.checked })}
                  />
                  แสดงผลรางวัลขวัญใจบนหน้าจอหลัก (TV)
                </label>

                <hr style={{ borderColor: 'rgba(255,255,255,0.08)', width: '100%' }} />
                <div className="form-field">
                  <label>ชื่อธนาคาร / พร้อมเพย์</label>
                  <input
                    placeholder="เช่น กสิกรไทย / พร้อมเพย์"
                    value={voteConfig.bankName}
                    onChange={e => setVoteConfig({ ...voteConfig, bankName: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>เลขที่บัญชี / เบอร์พร้อมเพย์</label>
                  <input
                    placeholder="เช่น 123-4-56789-0"
                    value={voteConfig.bankAccountNo}
                    onChange={e => setVoteConfig({ ...voteConfig, bankAccountNo: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>ชื่อบัญชี</label>
                  <input
                    placeholder="เช่น บจก. เสียงใหม่"
                    value={voteConfig.bankAccountName}
                    onChange={e => setVoteConfig({ ...voteConfig, bankAccountName: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>ราคาดอกไม้ต่อ 1 ดอก / 1 คะแนน (บาท)</label>
                  <input
                    type="number"
                    min={1}
                    value={voteConfig.votePricePerPoint}
                    onChange={e => setVoteConfig({ ...voteConfig, votePricePerPoint: Number(e.target.value) })}
                  />
                </div>
                <button type="submit" className="btn-primary" disabled={loading}>
                  <Save size={15} /> บันทึกการตั้งค่าโหวต
                </button>
              </form>
            </div>

            <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
              <div className="panel-card">
                <h2>สร้างรหัสคูปอง &amp; เพิ่มคะแนน Manual</h2>
                <form
                  className="inline-form"
                  onSubmit={async e => {
                    e.preventDefault();
                    setLoading(true);
                    try {
                      const res = await singingApi.generateCoupons(apiUrl, session, couponGen);
                      showToast(`สร้างคูปองใหม่ ${res.created.length} รหัสแล้ว`);
                      await refreshData();
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'สร้างคูปองไม่สำเร็จ', 'err');
                    } finally {
                      setLoading(false);
                    }
                  }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div className="form-field">
                      <label>จำนวนคูปอง (ใบ)</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={couponGen.count}
                        onChange={e => setCouponGen({ ...couponGen, count: Number(e.target.value) })}
                      />
                    </div>
                    <div className="form-field">
                      <label>จำนวนดอกไม้ต่อใบ (1 ดอก = 1 คะแนน)</label>
                      <input
                        type="number"
                        min={1}
                        value={couponGen.points}
                        onChange={e => setCouponGen({ ...couponGen, points: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn-secondary" disabled={loading}>
                    <Plus size={15} /> สร้างรหัสคูปอง
                  </button>
                </form>

                <form
                  className="inline-form"
                  onSubmit={async e => {
                    e.preventDefault();
                    if (!manualVote.contestantId) return;
                    setLoading(true);
                    try {
                      await singingApi.addManualVote(apiUrl, session, manualVote);
                      showToast(`เพิ่มคะแนนโหวต +${manualVote.points} แล้ว`);
                      await refreshData();
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'เพิ่มคะแนนไม่สำเร็จ', 'err');
                    } finally {
                      setLoading(false);
                    }
                  }}
                >
                  <div className="form-field">
                    <label>เพิ่มคะแนนโหวตแบบ Manual (เช่น ดอกไม้/หน้างาน)</label>
                    <select
                      value={manualVote.contestantId}
                      onChange={e => setManualVote({ ...manualVote, contestantId: e.target.value })}
                      required
                    >
                      <option value="">-- เลือกผู้เข้าแข่งขัน --</option>
                      {roundContestants.map(c => (
                        <option key={c.id} value={c.id}>#{c.no} {c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 8 }}>
                    <input
                      type="number"
                      min={1}
                      value={manualVote.points}
                      onChange={e => setManualVote({ ...manualVote, points: Number(e.target.value) })}
                    />
                    <input
                      placeholder="หมายเหตุ"
                      value={manualVote.note}
                      onChange={e => setManualVote({ ...manualVote, note: e.target.value })}
                    />
                  </div>
                  <button type="submit" className="btn-primary" disabled={loading}>
                    <Plus size={15} /> เพิ่มคะแนนโหวตทันที
                  </button>
                </form>
              </div>

              <div className="panel-card">
                <h2>คำขอเติมคูปอง (ตรวจสลิป)</h2>
                <div className="table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>ผู้โอน</th>
                        <th>ยอด/โหวต</th>
                        <th>สลิป</th>
                        <th>สถานะ / คูปอง</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(voteAdmin?.topups ?? []).slice(0, 15).map(t => (
                        <tr key={t.id}>
                          <td>
                            <b>{t.buyerName}</b>
                            <small style={{ display: 'block', color: '#94a3b8' }}>{t.phone}</small>
                          </td>
                          <td>{t.amount}฿ / 💐 {t.points} ดอก</td>
                          <td>
                            {t.slipUrl ? (
                              <a href={t.slipUrl} target="_blank" rel="noreferrer" className="btn-sm">
                                ดูสลิป
                              </a>
                            ) : '—'}
                          </td>
                          <td>
                            {t.status === 'pending' ? (
                              <div className="action-cell">
                                <button
                                  type="button"
                                  className="btn-sm btn-live"
                                  onClick={async () => {
                                    const res = await singingApi.reviewTopupRequest(apiUrl, session, {
                                      id: t.id,
                                      decision: 'approved',
                                    });
                                    showToast(`อนุมัติแล้ว! รหัสคูปอง: ${res.couponCode}`);
                                    await refreshData();
                                  }}
                                >
                                  อนุมัติ
                                </button>
                                <button
                                  type="button"
                                  className="btn-sm"
                                  onClick={async () => {
                                    await singingApi.reviewTopupRequest(apiUrl, session, {
                                      id: t.id,
                                      decision: 'rejected',
                                    });
                                    showToast('ปฏิเสธคำขอแล้ว');
                                    await refreshData();
                                  }}
                                >
                                  ปฏิเสธ
                                </button>
                              </div>
                            ) : (
                              <span className={t.status === 'approved' ? 'status-pill done' : 'status-pill waiting'}>
                                {t.couponCode || t.status}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel-card">
                <div className="card-head">
                  <h2>อันดับโหวต &amp; รหัสคูปองล่าสุด</h2>
                  {(voteAdmin?.standings ?? [])[0] && (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={loading}
                      onClick={() => {
                        const top = voteAdmin!.standings[0];
                        triggerAnnouncement({
                          mode: 'popular',
                          title: voteConfig.awardTitle || 'รางวัลขวัญใจมหาชน',
                          contestantId: top.contestantId,
                          scoreText: `💐 ${top.votes} ดอก`,
                        });
                      }}
                    >
                      <Award size={15} /> ขึ้นจอ: ประกาศรางวัลขวัญใจ
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
                  {(voteAdmin?.standings ?? []).slice(0, 5).map((s, idx) => (
                    <div key={s.contestantId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                      <span>{idx + 1}. #{s.no} {s.name}</span>
                      <b style={{ color: '#fbbf24' }}>💐 {s.votes} ดอก ({s.votes} คะแนน)</b>
                    </div>
                  ))}
                </div>
                <small style={{ color: '#94a3b8' }}>คูปองที่ยังไม่ใช้ล่าสุด:</small>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  {(voteAdmin?.coupons ?? [])
                    .filter(c => !c.used)
                    .slice(0, 12)
                    .map(c => (
                      <button
                        key={c.code}
                        type="button"
                        className="btn-sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(c.code);
                          showToast(`คัดลอก ${c.code} (${c.points} โหวต)`);
                        }}
                      >
                        {c.code} (💐 {c.points} ดอก)
                      </button>
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 7. DISPLAY & SETTINGS */}
        {adminTab === 'settings' && (
          <div className="two-col-grid">
            <div className="panel-card">
              <h2><Settings size={18} /> ตั้งค่าชื่องานและข้อความบนจอ</h2>
              <form className="inline-form" onSubmit={handleSaveEventSettings}>
                <div className="form-field">
                  <label>ชื่องาน / ชื่อรายการ</label>
                  <input
                    type="text"
                    placeholder="เช่น เสียงใหม่"
                    value={eventForm.showName}
                    onChange={e => setEventForm(prev => ({ ...prev, showName: e.target.value }))}
                    required
                  />
                </div>
                <div className="form-field">
                  <label>ชื่อรอง / สโลแกน (ภาษาอังกฤษหรือไทย)</label>
                  <input
                    type="text"
                    placeholder="เช่น THE VOICE OF TOMORROW"
                    value={eventForm.showSubtitle}
                    onChange={e => setEventForm(prev => ({ ...prev, showSubtitle: e.target.value }))}
                  />
                </div>
                <div className="form-field">
                  <label>ปี / ครั้งที่ / รุ่น</label>
                  <input
                    type="text"
                    placeholder="เช่น 2026"
                    value={eventForm.edition}
                    onChange={e => setEventForm(prev => ({ ...prev, edition: e.target.value }))}
                  />
                </div>
                <div className="form-field">
                  <label>ชื่อรอบที่แสดงบนจอ</label>
                  <input
                    type="text"
                    placeholder="เช่น รอบชิงชนะเลิศ"
                    value={eventForm.roundName}
                    onChange={e => setEventForm(prev => ({ ...prev, roundName: e.target.value }))}
                  />
                </div>
                <div className="form-field">
                  <label>ข้อความแถบวิ่งด้านล่าง</label>
                  <input
                    type="text"
                    placeholder="เช่น ร่วมส่งกำลังใจให้ผู้เข้าแข่งขัน..."
                    value={eventForm.tickerText}
                    onChange={e => setEventForm(prev => ({ ...prev, tickerText: e.target.value }))}
                  />
                </div>
                <button type="submit" className="btn-primary" disabled={loading}>
                  <Save size={16} /> บันทึกชื่องานและข้อความ
                </button>
              </form>
            </div>

            <div className="panel-card">
              <h2><Monitor size={18} /> ควบคุมจอแสดงผล (/singing-live)</h2>
              <div className="display-mode-buttons">
                <button
                  type="button"
                  className={adminData?.settings.displayMode === 'auto' ? 'active' : ''}
                  onClick={() => handleUpdateDisplayMode('auto')}
                >
                  <b>อัตโนมัติ (แนะนำ)</b>
                  <span>แสดงคะแนนทันทีเมื่อกรรมการให้คะแนนครบทุกท่าน</span>
                </button>
                <button
                  type="button"
                  className={adminData?.settings.displayMode === 'force_show' ? 'active' : ''}
                  onClick={() => handleUpdateDisplayMode('force_show')}
                >
                  <b>บังคับแสดงคะแนน</b>
                  <span>แสดงคะแนนทันทีแม้กรรมการยังให้ไม่ครบ</span>
                </button>
                <button
                  type="button"
                  className={adminData?.settings.displayMode === 'force_hide' ? 'active' : ''}
                  onClick={() => handleUpdateDisplayMode('force_hide')}
                >
                  <b>ซ่อนคะแนนชั่วคราว</b>
                  <span>ปิดการแสดงคะแนนบนจอทั้งหมด</span>
                </button>
              </div>
            </div>

            <div className="panel-card">
              <h2><Settings size={18} /> เปลี่ยนรอบการแข่งขัน</h2>
              <div className="round-switch-list">
                <button type="button" className="btn-secondary" onClick={() => handleUpdateRound('1', 'รอบคัดเลือก')}>
                  รอบที่ 1: รอบคัดเลือก
                </button>
                <button type="button" className="btn-secondary" onClick={() => handleUpdateRound('2', 'รอบรองชนะเลิศ')}>
                  รอบที่ 2: รอบรองชนะเลิศ
                </button>
                <button type="button" className="btn-secondary" onClick={() => handleUpdateRound('3', 'รอบชิงชนะเลิศ')}>
                  รอบที่ 3: รอบชิงชนะเลิศ
                </button>
              </div>
              <div className="criteria-preview">
                <div className="card-head">
                  <h3><Sliders size={15} /> จัดการเกณฑ์คะแนน (รวมเต็ม {criteriaDraft.reduce((s, c) => s + Number(c.maxScore || 0), 0)} คะแนน)</h3>
                  <button type="button" className="btn-sm" onClick={handleAddCriterion}>
                    <Plus size={14} /> เพิ่มเกณฑ์
                  </button>
                </div>
                <form className="criteria-editor-list" onSubmit={handleSaveCriteria}>
                  {criteriaDraft.map((cr, idx) => (
                    <div key={cr.id} className="criteria-editor-row">
                      <input
                        placeholder="ชื่อเกณฑ์ (เช่น น้ำเสียง)"
                        value={cr.name}
                        onChange={e =>
                          setCriteriaDraft(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                          )
                        }
                        required
                      />
                      <input
                        type="number"
                        min={1}
                        step={0.5}
                        placeholder="เต็ม"
                        value={cr.maxScore}
                        onChange={e =>
                          setCriteriaDraft(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, maxScore: Number(e.target.value) } : item))
                          )
                        }
                        required
                      />
                      <button
                        type="button"
                        className="btn-sm btn-danger"
                        title="ลบเกณฑ์นี้"
                        onClick={() => handleRemoveCriterion(idx)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                  <button type="submit" className="btn-primary" disabled={loading}>
                    <Save size={15} /> บันทึกเกณฑ์คะแนน
                  </button>
                </form>
              </div>
            </div>

            <div className="panel-card">
              <h2><Award size={18} /> ประกาศรางวัลพิเศษกำหนดเองขึ้นจอ TV</h2>
              <form
                className="inline-form"
                onSubmit={e => {
                  e.preventDefault();
                  if (!customAward.contestantId) return;
                  triggerAnnouncement({
                    mode: 'custom',
                    title: customAward.title.trim() || 'รางวัลพิเศษ',
                    contestantId: customAward.contestantId,
                    scoreText: customAward.scoreText.trim(),
                  });
                }}
              >
                <div className="form-field">
                  <label>ชื่อรางวัล</label>
                  <input
                    placeholder="เช่น รางวัลแต่งกายยอดเยี่ยม / ขวัญใจกรรมการ"
                    value={customAward.title}
                    onChange={e => setCustomAward({ ...customAward, title: e.target.value })}
                    required
                  />
                </div>
                <div className="form-field">
                  <label>เลือกผู้ได้รับรางวัล</label>
                  <select
                    value={customAward.contestantId}
                    onChange={e => setCustomAward({ ...customAward, contestantId: e.target.value })}
                    required
                  >
                    <option value="">-- เลือกผู้เข้าแข่งขัน --</option>
                    {roundContestants.map(c => (
                      <option key={c.id} value={c.id}>#{c.no} {c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label>ข้อความคะแนน / คำชมเพิ่มเติม (ไม่บังคับ)</label>
                  <input
                    placeholder="เช่น ยอดเยี่ยมแห่งปี"
                    value={customAward.scoreText}
                    onChange={e => setCustomAward({ ...customAward, scoreText: e.target.value })}
                  />
                </div>
                <div className="inline-form-actions">
                  <button type="submit" className="btn-primary" disabled={loading}>
                    <Monitor size={15} /> ขึ้นจอประกาศรางวัลนี้
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => triggerAnnouncement({ mode: 'none', title: '' })}
                  >
                    ปิดหน้าประกาศ
                  </button>
                </div>
              </form>
            </div>

            <div className="panel-card">
              <div className="card-head">
                <h2><Sliders size={18} /> จัดการรายการรางวัลย่อยข้างจอรางวัลหลัก</h2>
                {subAwards.length > 0 && (
                  <button
                    type="button"
                    className="btn-sm btn-danger"
                    onClick={() => saveSubAwardsList([], 'ล้างรายการรางวัลย่อยทั้งหมดแล้ว')}
                  >
                    ล้างทั้งหมด
                  </button>
                )}
              </div>

              <form
                className="inline-form"
                onSubmit={e => {
                  e.preventDefault();
                  if (!newSubAward.title.trim() || !newSubAward.contestantId) return;
                  const c = (adminData?.contestants ?? []).find(x => x.id === newSubAward.contestantId);
                  const next: SubAwardItem[] = [
                    ...subAwards,
                    {
                      id: 'SA-' + Date.now(),
                      title: newSubAward.title.trim(),
                      contestantId: newSubAward.contestantId,
                      no: c?.no || '',
                      name: c?.name || '',
                      scoreText: newSubAward.scoreText.trim(),
                    },
                  ];
                  setNewSubAward({ title: '', contestantId: '', scoreText: '' });
                  saveSubAwardsList(next, 'เพิ่มรางวัลย่อยข้างจอแล้ว');
                }}
              >
                <input
                  placeholder="ชื่อรางวัลย่อย (เช่น รองชนะเลิศอันดับ 1 / ขวัญใจมหาชน)"
                  value={newSubAward.title}
                  onChange={e => setNewSubAward({ ...newSubAward, title: e.target.value })}
                  required
                />
                <select
                  value={newSubAward.contestantId}
                  onChange={e => setNewSubAward({ ...newSubAward, contestantId: e.target.value })}
                  required
                >
                  <option value="">-- เลือกผู้ได้รับรางวัล --</option>
                  {roundContestants.map(c => (
                    <option key={c.id} value={c.id}>#{c.no} {c.name}</option>
                  ))}
                </select>
                <input
                  placeholder="คะแนน / ข้อความสั้น (เช่น 287.0 คะแนน หรือ 💐 50 ดอก)"
                  value={newSubAward.scoreText}
                  onChange={e => setNewSubAward({ ...newSubAward, scoreText: e.target.value })}
                />
                <button type="submit" className="btn-secondary" disabled={loading}>
                  <Plus size={15} /> เพิ่มลงรายการข้างจอ
                </button>
              </form>

              <div style={{ display: 'grid', gap: 8 }}>
                {subAwards.length === 0 ? (
                  <small style={{ color: '#94a3b8' }}>ยังไม่มีรายการรางวัลย่อย (จะแสดงด้านขวาเมื่อประกาศรางวัล)</small>
                ) : (
                  subAwards.map((sa, idx) => (
                    <div
                      key={sa.id || idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '8px 10px',
                        borderRadius: 9,
                        background: '#0b0f19',
                        border: '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.78rem', color: '#fbbf24', fontWeight: 700 }}>{sa.title}</div>
                        <div style={{ fontSize: '0.88rem' }}>
                          {sa.no ? `#${sa.no} ` : ''}{sa.name}
                          {sa.scoreText ? ` · ${sa.scoreText}` : ''}
                        </div>
                      </div>
                      <div className="action-cell" style={{ flexShrink: 0 }}>
                        {idx > 0 && (
                          <button
                            type="button"
                            className="btn-sm"
                            onClick={() => {
                              const copy = [...subAwards];
                              [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                              saveSubAwardsList(copy);
                            }}
                          >
                            ↑
                          </button>
                        )}
                        {idx < subAwards.length - 1 && (
                          <button
                            type="button"
                            className="btn-sm"
                            onClick={() => {
                              const copy = [...subAwards];
                              [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                              saveSubAwardsList(copy);
                            }}
                          >
                            ↓
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-sm btn-danger"
                          onClick={() => saveSubAwardsList(subAwards.filter((_, i) => i !== idx), 'ลบรางวัลย่อยแล้ว')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="panel-card" style={{ borderColor: 'rgba(239, 68, 68, 0.35)' }}>
              <h2 style={{ color: '#fca5a5' }}><Trash2 size={18} /> ล้างข้อมูลทดสอบเพื่อเริ่มงานจริง</h2>
              <p style={{ color: '#cbd5e1', fontSize: '0.86rem', margin: '0 0 12px' }}>
                ลบเฉพาะข้อมูลผู้เข้าแข่งขัน, คะแนน และผลสรุป (เก็บชื่องาน, กรรมการ, เกณฑ์คะแนน และเลขบัญชีไว้เหมือนเดิม) พร้อมรีเซ็ตกลับเป็นรอบที่ 1 และล้าง Cache ทันที
              </p>
              <label className="checkbox-inline" style={{ marginBottom: 12 }}>
                <input
                  type="checkbox"
                  checked={resetIncludeVotes}
                  onChange={e => setResetIncludeVotes(e.target.checked)}
                />
                ล้างข้อมูลโหวตดอกไม้, คูปอง และรายการเติมคูปองด้วย
              </label>
              <button
                type="button"
                className="btn-sm btn-danger"
                style={{ padding: '10px 16px', fontSize: '0.9rem' }}
                disabled={loading}
                onClick={async () => {
                  const confirmText = window.prompt(
                    '⚠️ ยืนยันการล้างข้อมูลทดสอบทั้งหมด?\nพิมพ์คำว่า RESET เพื่อยืนยัน (หัวตาราง, ชื่องาน, กรรมการ และเกณฑ์คะแนนจะไม่ถูกลบ)'
                  );
                  if (confirmText?.trim().toUpperCase() !== 'RESET') {
                    if (confirmText !== null) showToast('ยกเลิก: กรุณาพิมพ์ RESET ให้ถูกต้อง', 'err');
                    return;
                  }
                  setLoading(true);
                  try {
                    await singingApi.resetCompetitionData(apiUrl, session, resetIncludeVotes);
                    setSelectedRound('1');
                    showToast('ล้างข้อมูลทดสอบและรีเซ็ตเป็นรอบที่ 1 เรียบร้อยแล้ว');
                    await refreshData();
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'ล้างข้อมูลไม่สำเร็จ', 'err');
                  } finally {
                    setLoading(false);
                  }
                }}
              >
                <Trash2 size={15} /> ล้างข้อมูลทดสอบเพื่อเริ่มงานจริง
              </button>
            </div>
          </div>
        )}
      </main>

      {toast && <div className={`admin-toast ${toast.type}`}>{toast.text}</div>}
    </div>
  );
}

export default AdminPanel;
