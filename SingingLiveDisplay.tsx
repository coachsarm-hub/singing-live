import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowUpRight, Clock3, Crown, Flower2, Headphones, Mic2, Music2, Radio, Sparkles, Star, Trophy, Users, Volume2, Wifi } from 'lucide-react';
import { getAppsScriptUrl, normalizePhotoUrl, singingApi } from './api';
import type { DisplayData } from './types';
import './SingingLiveDisplay.css';

type DemoContestant = {
  no: string;
  name: string;
  song: string;
  artist: string;
  score: number;
  status: 'live' | 'waiting' | 'done';
  photoUrl?: string;
};

const initialContestants: DemoContestant[] = [
  { no: '01', name: 'พิมพ์ชนก วัฒนกุล', song: 'เธอทั้งนั้น', artist: 'Groove Riders', score: 277, status: 'done' },
  { no: '02', name: 'ธนกร ศรีสวัสดิ์', song: 'ฤดูที่แตกต่าง', artist: 'บอย โกสิยพงษ์', score: 287, status: 'done' },
  { no: '03', name: 'ณัฐชา พรหมมา', song: 'ซ่อนกลิ่น', artist: 'Palmy', score: 0, status: 'live' },
  { no: '04', name: 'กิตติพงษ์ อินทร์แก้ว', song: 'แสงสุดท้าย', artist: 'Bodyslam', score: 0, status: 'waiting' },
  { no: '05', name: 'อรทัย แสงจันทร์', song: 'ลืมไป', artist: 'Wanyai', score: 0, status: 'waiting' },
];

const demoJudges = [
  { judgeId: 'J001', judgeName: 'ครูปุ้ม', judgeRole: 'VOCAL COACH', hasScored: true, score: 95 },
  { judgeId: 'J002', judgeName: 'พี่หนึ่ง', judgeRole: 'MUSIC PRODUCER', hasScored: true, score: 92 },
  { judgeId: 'J003', judgeName: 'คุณแอน', judgeRole: 'ARTIST', hasScored: true, score: 96 },
];

export function SingingLiveDisplay({ apiUrl: propApiUrl, pollIntervalMs = 4000 }: { apiUrl?: string; pollIntervalMs?: number }) {
  const apiUrl = getAppsScriptUrl(propApiUrl);
  const isLiveConnected = Boolean(apiUrl);

  const [liveData, setLiveData] = useState<DisplayData | null>(null);
  const [connectionOk, setConnectionOk] = useState<boolean>(true);
  const [now, setNow] = useState(new Date());
  const [seconds, setSeconds] = useState(0);
  const [demoShowScore, setDemoShowScore] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const lastUpdatedRef = useRef<string>('');
  const lastContestantIdRef = useRef<string>('');

  // Clock & stage elapsed timer
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    const elapsed = window.setInterval(() => setSeconds(value => value + 1), 1000);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(elapsed);
    };
  }, []);

  // Live Apps Script polling OR fallback Demo Mode
  useEffect(() => {
    if (!isLiveConnected) {
      const demo = window.setInterval(() => {
        setDemoShowScore(value => !value);
        setHighlight(true);
        window.setTimeout(() => setHighlight(false), 900);
      }, 12000);
      return () => window.clearInterval(demo);
    }

    let cancelled = false;
    const fetchDisplay = async () => {
      try {
        const data = await singingApi.getDisplayData(apiUrl);
        if (cancelled) return;
        setLiveData(data);
        setConnectionOk(true);

        const currentId = data.currentContestant?.id ?? '';
        if (currentId && currentId !== lastContestantIdRef.current) {
          lastContestantIdRef.current = currentId;
          setSeconds(0);
        }

        if (lastUpdatedRef.current && data.updatedAt !== lastUpdatedRef.current) {
          setHighlight(true);
          window.setTimeout(() => setHighlight(false), 1200);
        }
        lastUpdatedRef.current = data.updatedAt;
      } catch {
        if (!cancelled) setConnectionOk(false);
      }
    };

    fetchDisplay();
    const poller = window.setInterval(fetchDisplay, pollIntervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(poller);
    };
  }, [apiUrl, isLiveConnected, pollIntervalMs]);

  const formatTime = (date: Date) =>
    new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
  const elapsedTime = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  // Derive unified view state from either Live Apps Script data or Demo fallback
  const showSubtitle = liveData?.settings.showSubtitle ?? 'THE VOICE OF TOMORROW';
  const showName = liveData?.settings.showName ?? 'เสียงใหม่';
  const roundName = liveData?.settings.roundName ?? 'รอบชิงชนะเลิศ';
  const edition = liveData?.settings.edition ?? '2026';
  const currentRoundLabel = liveData ? `ROUND ${liveData.settings.currentRound}` : 'FINAL';
  const tickerText = liveData?.settings.tickerText || 'ร่วมส่งกำลังใจให้ผู้เข้าแข่งขันคนโปรดของคุณ #เสียงใหม่2026';

  const demoCurrent = initialContestants.find(item => item.status === 'live') ?? initialContestants.find(item => item.status === 'waiting');
  const demoNext = initialContestants.find(item => item.status === 'waiting');
  const demoLeaders = initialContestants.filter(item => item.score > 0).sort((a, b) => b.score - a.score);

  const current = liveData ? liveData.currentContestant : demoCurrent;
  const currentPhoto = normalizePhotoUrl(current?.photoUrl);
  const nextUp = liveData ? liveData.nextContestant : demoNext;
  const nextPhoto = normalizePhotoUrl(nextUp?.photoUrl);
  const judges = liveData ? liveData.currentJudges : demoJudges;
  const showScore = liveData ? liveData.currentScoreSummary.showScore : demoShowScore;
  const totalScoreDisplay = liveData
    ? liveData.currentScoreSummary.totalScore.toFixed(1)
    : '283.0';
  const scoreSubtext = liveData
    ? showScore
      ? `จากกรรมการ ${liveData.currentScoreSummary.scoredJudges} ท่าน`
      : `รอคะแนน (${liveData.currentScoreSummary.scoredJudges}/${liveData.currentScoreSummary.expectedJudges} ท่าน)`
    : showScore
      ? 'จากกรรมการ 3 ท่าน'
      : 'รอประกาศคะแนน';

  const leaders = liveData
    ? liveData.leaderboard.map(r => ({
        no: r.no,
        name: r.name,
        song: r.song || '',
        score: r.totalScore,
        photoUrl: normalizePhotoUrl(r.photoUrl),
      }))
    : demoLeaders;

  const totalContestants = liveData ? liveData.totalContestantsInRound : 12;

  return (
    <main className="singing-display">
      <div className="gala-stardust" aria-hidden="true" />
      <div className="gala-stage-arc" aria-hidden="true" />
      <div className="spotlight spotlight-center" aria-hidden="true" />
      <div className="spotlight spotlight-left" aria-hidden="true" />
      <div className="spotlight spotlight-right" aria-hidden="true" />

      <header className="broadcast-header">
        <div className="show-brand">
          <div className="brand-mark"><Mic2 size={24} /></div>
          <div>
            <span className="brand-kicker">{showSubtitle}</span>
            <div className="brand-name">{showName}</div>
          </div>
        </div>
        <div className="show-title">
          <span className="live-label"><i /> LIVE SHOW</span>
          <span className="show-edition">{roundName} <b>{edition}</b></span>
        </div>
        <div className="broadcast-right">
          <div className="signal">
            <Wifi size={15} />
            <span>{isLiveConnected ? (connectionOk ? 'ON AIR' : 'RECONNECTING') : 'DEMO MODE'}</span>
          </div>
          <span className="header-divider" />
          <div className="broadcast-time"><span>เวลา</span><b>{formatTime(now)}</b></div>
        </div>
      </header>

      <section className="broadcast-body">
        <div className="main-stage">
          <div className="stage-topline">
            <div><span className="eyebrow"><Sparkles size={13} /> THE STAGE</span><h1>เวทีแห่งเสียง<span>•</span></h1></div>
            <div className="round-chip"><span>STAGE</span><b>{currentRoundLabel}</b></div>
          </div>

          <div className="performer-card">
            <div className="performer-glow" />
            <div className="performer-copy">
              <div className="performer-status"><span className="pulse-dot" /> กำลังแสดง</div>
              <div className="contestant-number">CONTESTANT <strong>#{current?.no ?? '—'}</strong></div>
              <h2>{current?.name ?? 'รอผู้เข้าแข่งขัน'}</h2>
              <div className="song-line"><Music2 size={18} /><span>{current?.song ?? '—'}</span><i />{current?.artist ?? '—'}</div>
              <div className="performance-meta"><span><Clock3 size={15} /> {elapsedTime}</span><span><Headphones size={15} /> LIVE PERFORMANCE</span></div>
            </div>

            <div className="performer-visual">
              {currentPhoto ? (
                <div className="performer-photo-frame">
                  <img src={currentPhoto} alt={current?.name || 'ผู้เข้าแข่งขัน'} />
                  <span className="photo-badge">#{current?.no ?? '—'}</span>
                </div>
              ) : (
                <div className="stage-art" aria-hidden="true">
                  <div className="stage-ring ring-one" /><div className="stage-ring ring-two" /><div className="stage-ring ring-three" />
                  <div className="stage-spot"><Mic2 size={58} strokeWidth={1.3} /></div>
                  <div className="stage-floor" />
                  <div className="stage-glint glint-a">✦</div><div className="stage-glint glint-b">✧</div><div className="stage-glint glint-c">✦</div>
                </div>
              )}
            </div>

            <div className="score-overlay">
              <span>คะแนนรวม</span>
              <strong>{showScore ? totalScoreDisplay : '— —'}</strong>
              <small>{scoreSubtext}</small>
            </div>
          </div>

          <div className="judge-strip">
            <div className="judge-heading">
              <div className="judge-icon"><Star size={17} /></div>
              <div><b>คะแนนกรรมการ</b><span>JUDGES’ SCORE</span></div>
            </div>
            {judges.map((judge, index) => (
              <div className="judge-item" key={judge.judgeId}>
                <div className="judge-avatar">{judge.judgeName.slice(-1)}</div>
                <div className="judge-info">
                  <b>{judge.judgeName}</b>
                  <span>{judge.judgeRole}</span>
                </div>
                <strong className={showScore ? 'judge-score visible' : 'judge-score'}>
                  {showScore && judge.score !== null ? judge.score : judge.hasScored ? '✓' : '–.–'}
                </strong>
                {index < judges.length - 1 && <i className="judge-separator" />}
              </div>
            ))}
          </div>
        </div>

        <aside className="scoreboard">
          <div className="scoreboard-head">
            <div><span className="eyebrow"><Trophy size={13} /> LIVE RANKING</span><h2>ตารางคะแนน</h2></div>
            <span className="refresh-badge"><Activity size={13} /> LIVE</span>
          </div>

          <div className="leader-card">
            {leaders[0]?.photoUrl ? (
              <img className="leader-avatar" src={leaders[0].photoUrl} alt={leaders[0].name} />
            ) : (
              <div className="leader-crown"><Crown size={20} /></div>
            )}
            <div className="leader-info">
              <span>อันดับ 1 · คะแนนสูงสุด</span>
              <b>{leaders[0]?.name ?? '—'}</b>
              <small>{leaders[0]?.song || 'รอผลคะแนน'}</small>
            </div>
            <div className="leader-score">{leaders[0] ? leaders[0].score.toFixed(1) : '—'}<small>PTS</small></div>
            <ArrowUpRight className="leader-arrow" size={16} />
          </div>

          <div className="ranking-list">
            <div className="ranking-label"><span>อันดับ / ผู้เข้าแข่งขัน</span><span>คะแนน</span></div>
            {leaders.map((person, index) => (
              <div className={`ranking-row ${index === 0 ? 'rank-first' : ''}`} key={person.no}>
                <span className="rank-number">{String(index + 1).padStart(2, '0')}</span>
                {person.photoUrl && (
                  <img className="rank-avatar" src={person.photoUrl} alt={person.name} />
                )}
                <div className="rank-name"><b>{person.name}</b><small>หมายเลข {person.no}</small></div>
                <strong>{person.score.toFixed(1)}</strong>
                <span className="rank-trend">{index === 0 ? '✦' : '—'}</span>
              </div>
            ))}
            {leaders.length < 3 && (
              <div className="ranking-empty">
                <span>✦</span>
                <p>รอคะแนนผู้เข้าแข่งขัน<br />แล้วพบกับอันดับล่าสุดที่นี่</p>
              </div>
            )}
          </div>

          <div className="up-next">
            {nextPhoto ? (
              <img className="up-next-avatar" src={nextPhoto} alt={nextUp?.name || 'คนถัดไป'} />
            ) : (
              <div className="up-next-icon"><Mic2 size={17} /></div>
            )}
            <div><span>UP NEXT</span><b>{nextUp?.name ?? 'รอติดตาม'}</b></div>
            <span className="up-next-no">#{nextUp?.no ?? '—'}</span>
          </div>

          {liveData?.popularVote?.showVoteOnDisplay && liveData.popularVote.standings.length > 0 && (
            <div className="popular-vote-card">
              <div className="popular-vote-head">
                <span><Flower2 size={14} /> {liveData.popularVote.awardTitle}</span>
                <small>POPULAR VOTE</small>
              </div>
              {liveData.popularVote.standings.slice(0, 3).map((item, idx) => (
                <div key={item.contestantId} className="popular-vote-row">
                  <span>{idx + 1}. #{item.no} {item.name}</span>
                  <b>💐 {item.votes} ดอก</b>
                </div>
              ))}
            </div>
          )}

          <div className="stats-row">
            <div><Users size={15} /><span>ผู้เข้าแข่งขัน</span><b>{totalContestants}</b></div>
            <div><Volume2 size={15} /><span>กำลังออกอากาศ</span><b>LIVE</b></div>
          </div>
        </aside>
      </section>

      <footer className="broadcast-footer">
        <div className="footer-event"><Radio size={15} /><span>{showName} {edition}</span><i /> <span>{roundName}</span></div>
        <div className="ticker"><span>✦</span> {tickerText}</div>
        <div className="footer-right"><span className="powered">POWERED BY</span><b>LIVE<span>ON</span></b></div>
      </footer>

      {liveData?.announcement && liveData.announcement.mode !== 'none' && (
        <div className="award-overlay" role="dialog" aria-live="polite">
          <div className="award-spotlight" aria-hidden="true" />
          <div
            className={`award-stage-layout ${
              (liveData.subAwards?.length ?? 0) > 0 ? 'has-sub-awards' : ''
            }`}
          >
            <div className="award-card">
              <div className="award-kicker">
                {liveData.announcement.mode === 'popular' ? <Flower2 size={18} /> : <Trophy size={18} />}
                <span>{liveData.announcement.subtitle || `${showName} ${edition}`}</span>
              </div>

              <h2 className="award-title">{liveData.announcement.title}</h2>

              {liveData.announcement.mode === 'suspense' ? (
                <div className="award-suspense">
                  <div className="award-suspense-ring">
                    <Crown size={54} />
                  </div>
                  <p>กำลังจะประกาศผลรางวัล... โปรดติดตาม!</p>
                </div>
              ) : (
                <div className="award-winner-body">
                  {normalizePhotoUrl(liveData.announcement.photoUrl) ? (
                    <div className="award-photo-frame">
                      <img
                        src={normalizePhotoUrl(liveData.announcement.photoUrl)}
                        alt={liveData.announcement.name || 'ผู้ได้รับรางวัล'}
                      />
                      {liveData.announcement.no && (
                        <span className="award-no-badge">#{liveData.announcement.no}</span>
                      )}
                    </div>
                  ) : (
                    <div className="award-trophy-fallback">
                      <Crown size={64} />
                      {liveData.announcement.no && <b>#{liveData.announcement.no}</b>}
                    </div>
                  )}

                  <div className="award-winner-info">
                    {liveData.announcement.no && (
                      <span className="award-contestant-tag">CONTESTANT #{liveData.announcement.no}</span>
                    )}
                    <h3>{liveData.announcement.name || '—'}</h3>
                    {liveData.announcement.song && (
                      <p className="award-song">
                        <Music2 size={18} /> {liveData.announcement.song}
                        {liveData.announcement.artist ? ` — ${liveData.announcement.artist}` : ''}
                      </p>
                    )}
                    {liveData.announcement.scoreText && (
                      <div className="award-score-pill">{liveData.announcement.scoreText}</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {(liveData.subAwards?.length ?? 0) > 0 && (
              <aside className="sub-awards-panel">
                <div className="sub-awards-head">
                  <span><Sparkles size={15} /> ทำเนียบรางวัล</span>
                  <small>HONORS &amp; AWARDS</small>
                </div>
                <div className="sub-awards-list">
                  {liveData.subAwards!.map((sa, idx) => {
                    const thumb = normalizePhotoUrl(sa.photoUrl);
                    return (
                      <div key={sa.id || idx} className="sub-award-row">
                        <div className="sub-award-rank">{idx + 1}</div>
                        {thumb ? (
                          <img className="sub-award-avatar" src={thumb} alt={sa.name} />
                        ) : (
                          <div className="sub-award-icon"><Trophy size={16} /></div>
                        )}
                        <div className="sub-award-copy">
                          <span className="sub-award-title">{sa.title}</span>
                          <b>{sa.no ? `#${sa.no} ` : ''}{sa.name}</b>
                          {sa.scoreText && <small>{sa.scoreText}</small>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </aside>
            )}
          </div>
        </div>
      )}

      <div className={`update-toast ${highlight ? 'update-toast-show' : ''}`}><span /> ตารางคะแนนอัปเดตแล้ว</div>
    </main>
  );
}

export default SingingLiveDisplay;
