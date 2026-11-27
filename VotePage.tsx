import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Flower2,
  Landmark,
  Phone,
  RefreshCw,
  Ticket,
  Trophy,
  Upload,
} from 'lucide-react';
import { compressImageToDataUrl, getAppsScriptUrl, normalizePhotoUrl, singingApi } from './api';
import type { VotePublicData, VoterLookupResult } from './types';
import './AdminPanel.css';

function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server';
  const key = 'singing_live_device_id';
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = 'DEV-' + Math.random().toString(36).substring(2, 10).toUpperCase();
    window.localStorage.setItem(key, id);
  }
  return id;
}

const LAST4_STORAGE_KEY = 'singing_live_voter_last4';

export function VotePage({ initialApiUrl }: { initialApiUrl?: string }) {
  const apiUrl = getAppsScriptUrl(initialApiUrl);
  const [data, setData] = useState<VotePublicData | null>(null);
  const [tab, setTab] = useState<'vote' | 'topup'>('vote');
  const [selectedContestantId, setSelectedContestantId] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [sendPoints, setSendPoints] = useState(1);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // 4-digit phone lookup wallet
  const [last4Input, setLast4Input] = useState(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem(LAST4_STORAGE_KEY) || '' : ''
  );
  const [wallet, setWallet] = useState<VoterLookupResult | null>(null);

  // Top-up form
  const [buyerName, setBuyerName] = useState('');
  const [phone, setPhone] = useState('');
  const [points, setPoints] = useState(5);
  const [slipUrl, setSlipUrl] = useState('');
  const [topupSuccessId, setTopupSuccessId] = useState('');

  const loadData = useCallback(async () => {
    if (!apiUrl) return;
    try {
      const res = await singingApi.getVoteData(apiUrl);
      setData(res);
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'โหลดข้อมูลโหวตไม่สำเร็จ' });
    }
  }, [apiUrl]);

  const lookupWallet = useCallback(
    async (digits: string, silent = false) => {
      const clean = digits.replace(/\D/g, '').slice(-4);
      if (clean.length !== 4 || !apiUrl) return;
      try {
        const res = await singingApi.lookupVoterCoupons(apiUrl, clean);
        setWallet(res);
        window.localStorage.setItem(LAST4_STORAGE_KEY, clean);
        if (res.activeCoupons.length > 0) {
          const first = res.activeCoupons[0];
          setCouponCode(first.code);
          setSendPoints(1);
        }
      } catch (err) {
        if (!silent) {
          setMessage({ type: 'err', text: err instanceof Error ? err.message : 'ค้นหาไม่สำเร็จ' });
        }
      }
    },
    [apiUrl]
  );

  useEffect(() => {
    loadData();
    if (last4Input.length === 4) {
      lookupWallet(last4Input, true);
    }
  }, [loadData, lookupWallet, last4Input]);

  const selectedCoupon = wallet?.activeCoupons.find(c => c.code === couponCode.trim().toUpperCase());
  const maxSendable = selectedCoupon ? Number(selectedCoupon.remainingPoints ?? selectedCoupon.points) : undefined;

  const handleVote = async (mode: 'free' | 'coupon') => {
    if (!selectedContestantId) {
      setMessage({ type: 'err', text: 'กรุณาเลือกผู้เข้าแข่งขันก่อนกดส่งดอกไม้' });
      return;
    }
    if (mode === 'coupon' && !couponCode.trim()) {
      setMessage({ type: 'err', text: 'กรุณากรอกรหัสคูปอง หรือรับคูปองด้วยเลขท้าย 4 ตัว' });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const res = await singingApi.submitVote(apiUrl, {
        contestantId: selectedContestantId,
        mode,
        deviceId: getOrCreateDeviceId(),
        couponCode: mode === 'coupon' ? couponCode.trim().toUpperCase() : undefined,
        sendPoints: mode === 'coupon' ? sendPoints : undefined,
      });
      const remText =
        mode === 'coupon' && res.remainingPoints !== undefined
          ? ` (คูปองนี้เหลืออีก ${res.remainingPoints} ดอก)`
          : '';
      setMessage({
        type: 'ok',
        text: `ส่งดอกไม้สำเร็จ +${res.addedPoints} ดอก (+${res.addedPoints} คะแนน)${remText}!`,
      });
      if (mode === 'coupon') {
        if (res.remainingPoints === 0) setCouponCode('');
        if (last4Input.length === 4) await lookupWallet(last4Input, true);
      }
      await loadData();
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'ส่งดอกไม้ไม่สำเร็จ' });
    } finally {
      setLoading(false);
    }
  };

  const pricePerPoint = data?.votePricePerPoint || 10;
  const totalAmount = points * pricePerPoint;

  const handleTopupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const cleanLast4 = phone.replace(/\D/g, '').slice(-4);
      const res = await singingApi.submitTopupRequest(apiUrl, {
        buyerName: buyerName.trim(),
        phone: phone.trim(),
        amount: totalAmount,
        points,
        slipUrl,
      });
      if (cleanLast4.length === 4) {
        setLast4Input(cleanLast4);
        window.localStorage.setItem(LAST4_STORAGE_KEY, cleanLast4);
      }
      setTopupSuccessId(res.id);
      setBuyerName('');
      setPhone('');
      setSlipUrl('');
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'ส่งคำขอไม่สำเร็จ' });
    } finally {
      setLoading(false);
    }
  };

  const showFree = data?.voteMode === 'free' || data?.voteMode === 'both';
  const showCoupon = data?.voteMode === 'coupon' || data?.voteMode === 'both';

  return (
    <div className="admin-shell">
      <div className="admin-login-card" style={{ maxWidth: 680, marginTop: 18 }}>
        <div className="login-brand" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="login-logo"><Flower2 size={24} /></div>
            <div>
              <h1>{data?.awardTitle || 'มอบดอกไม้รางวัลขวัญใจมหาชน'}</h1>
              <p>
                {data?.voteEnabled === false
                  ? 'ปิดรับการส่งดอกไม้ชั่วคราว'
                  : `💐 ดอกไม้ 1 ดอก = ${pricePerPoint} บาท = 1 คะแนน`}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              loadData();
              if (last4Input.length === 4) lookupWallet(last4Input, true);
            }}
          >
            <RefreshCw size={15} />
          </button>
        </div>

        {showCoupon && (
          <div className="role-switcher">
            <button type="button" className={tab === 'vote' ? 'active' : ''} onClick={() => setTab('vote')}>
              <Flower2 size={16} /> ส่งดอกไม้โหวต
            </button>
            <button type="button" className={tab === 'topup' ? 'active' : ''} onClick={() => setTab('topup')}>
              <CreditCard size={16} /> ซื้อดอกไม้ / เติมคูปอง
            </button>
          </div>
        )}

        {message && (
          <div
            className="form-error"
            style={
              message.type === 'ok'
                ? {
                    background: 'rgba(34, 197, 94, 0.16)',
                    borderColor: 'rgba(34, 197, 94, 0.5)',
                    color: '#86efac',
                  }
                : undefined
            }
          >
            {message.text}
          </div>
        )}

        {tab === 'vote' ? (
          <>
            {showCoupon && (
              <div className="url-config-box" style={{ marginBottom: 14 }}>
                <label>
                  <Phone size={13} style={{ verticalAlign: 'middle' }} /> รับคูปอง / เช็กยอดดอกไม้ด้วยเบอร์โทร (เลขท้าย 4 ตัว)
                </label>
                <div className="url-row">
                  <input
                    type="tel"
                    maxLength={4}
                    placeholder="กรอกเลขท้าย 4 ตัว เช่น 5678"
                    value={last4Input}
                    onChange={e => setLast4Input(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => lookupWallet(last4Input, false)}
                  >
                    เช็กยอด
                  </button>
                </div>

                {wallet && (
                  <div style={{ marginTop: 10, fontSize: '0.85rem' }}>
                    <div style={{ color: '#fbbf24', fontWeight: 700 }}>
                      💐 ดอกไม้คงเหลือของคุณ: {wallet.totalRemaining} ดอก
                    </div>
                    {wallet.activeCoupons.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                        {wallet.activeCoupons.map(c => (
                          <button
                            key={c.code}
                            type="button"
                            className={couponCode === c.code ? 'btn-primary' : 'btn-sm'}
                            style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                            onClick={() => {
                              setCouponCode(c.code);
                              setSendPoints(1);
                            }}
                          >
                            {c.code} (เหลือ {c.remainingPoints} ดอก)
                          </button>
                        ))}
                      </div>
                    )}
                    {wallet.pendingTopups.length > 0 && (
                      <div style={{ color: '#94a3b8', marginTop: 6 }}>
                        ⏳ มีรายการแจ้งโอนรอ Admin อนุมัติ {wallet.pendingTopups.length} รายการ
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="contestant-pick-list" style={{ marginBottom: 18 }}>
              {(data?.contestants ?? []).map(c => {
                const standing = data?.standings.find(s => s.contestantId === c.id);
                const isSelected = selectedContestantId === c.id;
                const photo = normalizePhotoUrl(c.photoUrl);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`pick-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedContestantId(c.id)}
                  >
                    <span className="pick-no">#{c.no}</span>
                    {photo && <img className="admin-thumb" src={photo} alt={c.name} />}
                    <div className="pick-info">
                      <b>{c.name}</b>
                      <small>{c.song}{c.artist ? ` — ${c.artist}` : ''}</small>
                    </div>
                    <div className="pick-meta">
                      <span style={{ color: '#fbbf24', fontWeight: 700 }}>
                        💐 {standing?.votes ?? 0} ดอก
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {data?.voteEnabled !== false && (
              <div style={{ display: 'grid', gap: 12 }}>
                {showFree && (
                  <button
                    type="button"
                    className="btn-primary btn-full"
                    disabled={loading}
                    onClick={() => handleVote('free')}
                  >
                    <Flower2 size={16} /> ส่งดอกไม้ฟรีให้ผู้เข้าแข่งขันที่เลือก (1 ดอก = 1 คะแนน)
                  </button>
                )}

                {showCoupon && (
                  <div className="url-config-box" style={{ marginBottom: 0 }}>
                    <label><Ticket size={13} style={{ verticalAlign: 'middle' }} /> ใช้รหัสคูปองส่งดอกไม้ (แบ่งส่งให้ใครกี่ดอกก็ได้)</label>
                    <div className="url-row" style={{ marginBottom: 8 }}>
                      <input
                        type="text"
                        placeholder="รหัสคูปอง เช่น VT-A1B2C"
                        value={couponCode}
                        onChange={e => setCouponCode(e.target.value.toUpperCase())}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                      <span style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>จำนวนที่จะส่ง:</span>
                      {[1, 3, 5, 10].map(n => (
                        <button
                          key={n}
                          type="button"
                          className={sendPoints === n ? 'btn-primary' : 'btn-sm'}
                          style={{ padding: '4px 10px' }}
                          disabled={maxSendable !== undefined && n > maxSendable}
                          onClick={() => setSendPoints(n)}
                        >
                          {n} ดอก
                        </button>
                      ))}
                      {maxSendable !== undefined && maxSendable > 0 && (
                        <button
                          type="button"
                          className={sendPoints === maxSendable ? 'btn-primary' : 'btn-sm'}
                          style={{ padding: '4px 10px' }}
                          onClick={() => setSendPoints(maxSendable)}
                        >
                          ทั้งหมด ({maxSendable})
                        </button>
                      )}
                      <input
                        type="number"
                        min={1}
                        max={maxSendable}
                        value={sendPoints}
                        onChange={e => setSendPoints(Math.max(1, Number(e.target.value)))}
                        style={{ width: 80 }}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn-primary btn-full"
                      disabled={loading}
                      onClick={() => handleVote('coupon')}
                    >
                      <Flower2 size={16} /> ส่งดอกไม้ {sendPoints} ดอกให้ผู้เข้าแข่งขันที่เลือก
                    </button>
                  </div>
                )}
              </div>
            )}

            {(data?.standings?.length ?? 0) > 0 && (
              <div className="criteria-preview" style={{ marginTop: 22 }}>
                <h3><Trophy size={15} /> อันดับคะแนนโหวตล่าสุด</h3>
                <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                  {data?.standings.slice(0, 5).map((s, idx) => (
                    <div
                      key={s.contestantId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.88rem',
                        padding: '6px 10px',
                        borderRadius: 8,
                        background: idx === 0 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(255,255,255,0.03)',
                      }}
                    >
                      <span>{idx + 1}. #{s.no} {s.name}</span>
                      <b style={{ color: '#fbbf24' }}>💐 {s.votes} ดอก ({s.votes} คะแนน)</b>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div>
            <div className="url-config-box">
              <label><Landmark size={14} style={{ verticalAlign: 'middle' }} /> ช่องทางโอนเงินเพื่อเติมคูปองโหวต</label>
              {data?.bankAccountNo ? (
                <div style={{ display: 'grid', gap: 4, fontSize: '0.92rem' }}>
                  <div>ธนาคาร: <b>{data.bankName || '-'}</b></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    เลขบัญชี / พร้อมเพย์: <b style={{ color: '#fbbf24', fontSize: '1.05rem' }}>{data.bankAccountNo}</b>
                    <button
                      type="button"
                      className="btn-sm"
                      onClick={() => {
                        navigator.clipboard?.writeText(data.bankAccountNo);
                        setMessage({ type: 'ok', text: 'คัดลอกเลขบัญชีแล้ว' });
                      }}
                    >
                      <Copy size={12} /> คัดลอก
                    </button>
                  </div>
                  <div>ชื่อบัญชี: <b>{data.bankAccountName || '-'}</b></div>
                  <small style={{ color: '#94a3b8' }}>อัตรา: 💐 ดอกไม้ 1 ดอก = {pricePerPoint} บาท = 1 คะแนน</small>
                </div>
              ) : (
                <small style={{ color: '#fca5a5' }}>
                  ผู้ดูแลระบบยังไม่ได้ตั้งค่าเลขบัญชีธนาคาร (ตั้งค่าได้ที่ /admin → โหวต &amp; ขวัญใจ)
                </small>
              )}
            </div>

            {topupSuccessId ? (
              <div className="panel-card" style={{ textAlign: 'center' }}>
                <CheckCircle2 size={42} color="#4ade80" style={{ margin: '0 auto 8px' }} />
                <h2 style={{ justifyContent: 'center', color: '#fbbf24' }}>ส่งคำขอเติมคูปองแล้ว!</h2>
                <p style={{ color: '#cbd5e1', fontSize: '0.9rem' }}>
                  รหัสอ้างอิง: <b>{topupSuccessId}</b><br />
                  เมื่อ Admin อนุมัติแล้ว สามารถกลับไปที่หน้า <b>ส่งดอกไม้โหวต</b> แล้วกรอก <b>เลขท้าย 4 ตัว ({last4Input || 'เบอร์โทรของคุณ'})</b> เพื่อรับดอกไม้ไปแบ่งส่งได้เลยครับ!
                </p>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      setTopupSuccessId('');
                      setTab('vote');
                      if (last4Input.length === 4) lookupWallet(last4Input, true);
                    }}
                  >
                    ไปหน้าส่งดอกไม้
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setTopupSuccessId('')}>
                    ซื้อดอกไม้เพิ่ม
                  </button>
                </div>
              </div>
            ) : (
              <form className="login-form" onSubmit={handleTopupSubmit}>
                <div className="form-field">
                  <label>เลือกจำนวนดอกไม้ (1 ดอก = {pricePerPoint} บาท = 1 คะแนน)</label>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                    {[1, 5, 10, 20, 50].map(p => (
                      <button
                        key={p}
                        type="button"
                        className={points === p ? 'btn-primary' : 'btn-secondary'}
                        onClick={() => setPoints(p)}
                      >
                        💐 {p} ดอก ({p * pricePerPoint} ฿)
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={1}
                    value={points}
                    onChange={e => setPoints(Math.max(1, Number(e.target.value)))}
                  />
                  <small style={{ color: '#fbbf24' }}>ยอดโอนทั้งหมด: {totalAmount} บาท (ได้ {points} ดอก / {points} คะแนน)</small>
                </div>

                <div className="form-field">
                  <label>ชื่อผู้โอน / ชื่อเล่น *</label>
                  <input
                    type="text"
                    placeholder="เช่น คุณเอ"
                    value={buyerName}
                    onChange={e => setBuyerName(e.target.value)}
                    required
                  />
                </div>

                <div className="form-field">
                  <label>เบอร์โทร (ใช้เลขท้าย 4 ตัวเพื่อรับดอกไม้) *</label>
                  <input
                    type="tel"
                    placeholder="เช่น 081-234-5678"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    required
                  />
                </div>

                <div className="form-field">
                  <label>แนบสลิปโอนเงิน</label>
                  <label className="btn-secondary upload-btn" style={{ width: '100%' }}>
                    <Upload size={15} /> อัปโหลดรูปสลิปโอนเงิน
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const url = await compressImageToDataUrl(file, 420, 0.7);
                          setSlipUrl(url);
                        } catch (err) {
                          setMessage({ type: 'err', text: err instanceof Error ? err.message : 'อ่านสลิปไม่สำเร็จ' });
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {slipUrl && (
                    <div className="photo-preview-row" style={{ marginTop: 8 }}>
                      <img src={slipUrl} alt="สลิปโอนเงิน" />
                      <button type="button" className="btn-sm btn-danger" onClick={() => setSlipUrl('')}>
                        ลบสลิป
                      </button>
                    </div>
                  )}
                </div>

                <button type="submit" className="btn-primary btn-full" disabled={loading}>
                  {loading ? 'กำลังส่งคำขอ...' : `แจ้งโอนเงิน ${totalAmount} บาท เพื่อรับคูปอง`}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default VotePage;
