import { useEffect, useState } from 'react';
import { CheckCircle2, Mic2, Music2, Sparkles, Upload, UserPlus } from 'lucide-react';
import { compressImageToDataUrl, getAppsScriptUrl, normalizePhotoUrl, singingApi } from './api';
import './AdminPanel.css';

export function RegisterForm({ initialApiUrl }: { initialApiUrl?: string }) {
  const apiUrl = getAppsScriptUrl(initialApiUrl);
  const [showInfo, setShowInfo] = useState<{ showName: string; edition: string; roundName: string }>({
    showName: 'เสียงใหม่',
    edition: '2026',
    roundName: 'รอบคัดเลือก',
  });

  const [name, setName] = useState('');
  const [song, setSong] = useState('');
  const [artist, setArtist] = useState('');
  const [phone, setPhone] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<{
    id: string;
    no: string;
    name: string;
    song: string;
    artist: string;
  } | null>(null);

  useEffect(() => {
    if (!apiUrl) return;
    singingApi
      .getDisplayData(apiUrl)
      .then(data => {
        setShowInfo({
          showName: data.settings.showName || 'เสียงใหม่',
          edition: String(data.settings.edition || '2026'),
          roundName: data.settings.roundName || 'รอบคัดเลือก',
        });
      })
      .catch(() => {});
  }, [apiUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiUrl) {
      setError('ยังไม่ได้ตั้งค่า Apps Script URL');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await singingApi.registerContestant(apiUrl, {
        name: name.trim(),
        song: song.trim(),
        artist: artist.trim(),
        phone: phone.trim(),
        photoUrl: photoUrl.trim(),
      });
      setSubmitted(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'สมัครไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSubmitted(null);
    setName('');
    setSong('');
    setArtist('');
    setPhone('');
    setPhotoUrl('');
    setError('');
  };

  return (
    <div className="admin-shell">
      <div className="admin-login-card" style={{ maxWidth: 520 }}>
        <div className="login-brand">
          <div className="login-logo"><Mic2 size={24} /></div>
          <div>
            <h1>สมัครเข้าประกวดร้องเพลง</h1>
            <p>{showInfo.showName} {showInfo.edition} · {showInfo.roundName}</p>
          </div>
        </div>

        {submitted ? (
          <div className="panel-card" style={{ textAlign: 'center', borderColor: 'rgba(245, 158, 11, 0.5)' }}>
            <CheckCircle2 size={46} color="#4ade80" style={{ margin: '0 auto 10px' }} />
            <h2 style={{ justifyContent: 'center', color: '#fbbf24' }}>ลงทะเบียนสำเร็จ!</h2>
            <p style={{ color: '#cbd5e1', margin: '6px 0 14px' }}>
              ข้อมูลของคุณถูกบันทึกเข้าระบบเรียบร้อยแล้ว
            </p>
            <div
              style={{
                background: 'rgba(245, 158, 11, 0.14)',
                border: '1px solid rgba(245, 158, 11, 0.45)',
                borderRadius: 12,
                padding: 16,
                marginBottom: 16,
              }}
            >
              <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>หมายเลขผู้เข้าแข่งขันของคุณ</div>
              <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#fbbf24' }}>#{submitted.no}</div>
              <div style={{ fontWeight: 700, fontSize: '1.05rem', marginTop: 4 }}>{submitted.name}</div>
              <div style={{ fontSize: '0.88rem', color: '#cbd5e1', marginTop: 2 }}>
                <Music2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                {submitted.song}{submitted.artist ? ` — ${submitted.artist}` : ''}
              </div>
            </div>
            <button type="button" className="btn-secondary btn-full" onClick={handleReset}>
              <UserPlus size={16} /> สมัครผู้เข้าแข่งขันคนถัดไป
            </button>
          </div>
        ) : (
          <form className="login-form" onSubmit={handleSubmit}>
            <div className="form-field">
              <label>ชื่อ-นามสกุล (หรือชื่อที่ใช้แสดงบนเวที) *</label>
              <input
                type="text"
                placeholder="เช่น ณัฐชา พรหมมา"
                value={name}
                onChange={e => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label>ชื่อเพลงที่ใช้ประกวด *</label>
              <input
                type="text"
                placeholder="เช่น ซ่อนกลิ่น"
                value={song}
                onChange={e => setSong(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label>ศิลปินต้นฉบับ</label>
              <input
                type="text"
                placeholder="เช่น Palmy"
                value={artist}
                onChange={e => setArtist(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label>เบอร์โทรติดต่อ *</label>
              <input
                type="tel"
                placeholder="เช่น 081-234-5678"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label>รูปถ่ายผู้สมัคร (สำหรับแสดงบนหน้าจอเวที)</label>
              <div className="photo-upload-box">
                <div className="photo-upload-controls">
                  <label className="btn-secondary upload-btn" style={{ width: '100%' }}>
                    <Upload size={15} /> เลือกรูปจากมือถือ / คอมพิวเตอร์
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await compressImageToDataUrl(file);
                          setPhotoUrl(dataUrl);
                          setError('');
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'อัปโหลดรูปไม่สำเร็จ');
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {photoUrl && (
                  <div className="photo-preview-row">
                    <img src={normalizePhotoUrl(photoUrl)} alt="รูปผู้สมัคร" />
                    <button type="button" className="btn-sm btn-danger" onClick={() => setPhotoUrl('')}>
                      ลบรูป
                    </button>
                  </div>
                )}
              </div>
            </div>

            {error && <div className="form-error">{error}</div>}

            <button type="submit" className="btn-primary btn-full" disabled={loading}>
              <Sparkles size={16} /> {loading ? 'กำลังส่งใบสมัคร...' : 'ยืนยันการสมัครเข้าประกวด'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default RegisterForm;
