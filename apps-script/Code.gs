/**
 * Singing Live Contest — Google Apps Script Backend
 * 
 * Sheets used:
 * - Contestants: id | no | name | song | artist | round | order | status
 * - Judges:      id | name | role | pin | active
 * - Criteria:    id | name | maxScore | weight | order
 * - Scores:      contestantId | judgeId | round | subScores | totalScore | updatedAt
 * - Settings:    key | value
 * - Results:     round | contestantId | no | name | totalScore | averageScore | scoredJudges | expectedJudges | isComplete | rank | updatedAt
 */

const SHEET_NAMES = {
  CONTESTANTS: 'Contestants',
  JUDGES: 'Judges',
  CRITERIA: 'Criteria',
  SCORES: 'Scores',
  SETTINGS: 'Settings',
  RESULTS: 'Results',
  VOTES: 'Votes',
  VOTE_COUPONS: 'VoteCoupons',
  TOPUPS: 'Topups',
};

const CACHE_KEYS = {
  DISPLAY_DATA: 'display_data_v1',
  VOTE_DATA: 'vote_data_v1',
};

function getCacheJson_(key) {
  try {
    const raw = CacheService.getScriptCache().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function setCacheJson_(key, obj, ttlSeconds) {
  try {
    const raw = JSON.stringify(obj);
    if (raw && raw.length < 95000) {
      CacheService.getScriptCache().put(key, raw, ttlSeconds || 30);
    }
  } catch (e) {
    // Ignore cache write errors
  }
}

function invalidatePublicCaches_() {
  try {
    CacheService.getScriptCache().removeAll([
      CACHE_KEYS.DISPLAY_DATA,
      CACHE_KEYS.VOTE_DATA,
    ]);
  } catch (e) {
    // Ignore cache clear errors
  }
}

// ==========================================
// 1. INITIAL SETUP (Run once from Apps Script Editor)
// ==========================================

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  ensureSheet_(ss, SHEET_NAMES.CONTESTANTS, [
    'id', 'no', 'name', 'song', 'artist', 'round', 'order', 'status', 'photoUrl', 'phone',
  ], [
    ['C001', '01', 'พิมพ์ชนก วัฒนกุล', 'เธอทั้งนั้น', 'Groove Riders', '1', 1, 'done', '', ''],
    ['C002', '02', 'ธนกร ศรีสวัสดิ์', 'ฤดูที่แตกต่าง', 'บอย โกสิยพงษ์', '1', 2, 'done', '', ''],
    ['C003', '03', 'ณัฐชา พรหมมา', 'ซ่อนกลิ่น', 'Palmy', '1', 3, 'live', '', ''],
    ['C004', '04', 'กิตติพงษ์ อินทร์แก้ว', 'แสงสุดท้าย', 'Bodyslam', '1', 4, 'waiting', '', ''],
    ['C005', '05', 'อรทัย แสงจันทร์', 'ลืมไป', 'Wanyai', '1', 5, 'waiting', '', ''],
  ]);

  ensureSheet_(ss, SHEET_NAMES.JUDGES, [
    'id', 'name', 'role', 'pin', 'active',
  ], [
    ['J001', 'ครูปุ้ม', 'VOCAL COACH', '1111', true],
    ['J002', 'พี่หนึ่ง', 'MUSIC PRODUCER', '2222', true],
    ['J003', 'คุณแอน', 'ARTIST', '3333', true],
  ]);

  ensureSheet_(ss, SHEET_NAMES.CRITERIA, [
    'id', 'name', 'maxScore', 'order',
  ], [
    ['CR01', 'น้ำเสียงและเทคนิค', 40, 1],
    ['CR02', 'จังหวะและทำนอง', 30, 2],
    ['CR03', 'อารมณ์และการสื่อสาร', 30, 3],
  ]);

  ensureSheet_(ss, SHEET_NAMES.SCORES, [
    'contestantId', 'judgeId', 'round', 'subScores', 'totalScore', 'updatedAt',
  ], [
    ['C001', 'J001', '1', '{"CR01":37,"CR02":28,"CR03":27}', 92, new Date().toISOString()],
    ['C001', 'J002', '1', '{"CR01":36,"CR02":28,"CR03":28}', 92, new Date().toISOString()],
    ['C001', 'J003', '1', '{"CR01":38,"CR02":27,"CR03":28}', 93, new Date().toISOString()],
    ['C002', 'J001', '1', '{"CR01":38,"CR02":29,"CR03":29}', 96, new Date().toISOString()],
    ['C002', 'J002', '1', '{"CR01":39,"CR02":28,"CR03":28}', 95, new Date().toISOString()],
    ['C002', 'J003', '1', '{"CR01":38,"CR02":29,"CR03":29}', 96, new Date().toISOString()],
  ]);

  ensureSheet_(ss, SHEET_NAMES.SETTINGS, [
    'key', 'value',
  ], [
    ['showName', 'เสียงใหม่'],
    ['showSubtitle', 'THE VOICE OF TOMORROW'],
    ['edition', '2026'],
    ['currentRound', '1'],
    ['roundName', 'รอบคัดเลือก'],
    ['totalRounds', '3'],
    ['displayMode', 'auto'], // auto | force_show | force_hide
    ['allowJudgeEdit', 'true'],
    ['tickerText', 'ร่วมส่งกำลังใจให้ผู้เข้าแข่งขันคนโปรดของคุณ #เสียงใหม่2026'],
    ['adminPin', '9999'],
  ]);

  ensureSheet_(ss, SHEET_NAMES.RESULTS, [
    'round', 'contestantId', 'no', 'name', 'totalScore', 'averageScore',
    'scoredJudges', 'expectedJudges', 'isComplete', 'rank', 'updatedAt',
  ], []);

  calculateResults('1');
  return 'Setup complete!';
}

function ensureSheet_(ss, name, headers, defaultRows) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    if (defaultRows && defaultRows.length > 0) {
      sheet.getRange(2, 1, defaultRows.length, headers.length).setValues(defaultRows);
    }
  }
  return sheet;
}

// ==========================================
// 2. WEB APP ENTRYPOINTS (GET / POST)
// ==========================================

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'getDisplayData';
    const round = e && e.parameter && e.parameter.round;

    switch (action) {
      case 'getDisplayData':
        return jsonResponse_({ ok: true, data: getDisplayData() });
      case 'getPublicContestants':
        return jsonResponse_({ ok: true, data: getContestants(round) });
      case 'getVoteData':
        return jsonResponse_({ ok: true, data: getVoteData() });
      case 'lookupVoterCoupons':
        return jsonResponse_({ ok: true, data: lookupVoterCoupons(e && e.parameter && e.parameter.last4) });
      default:
        return jsonResponse_({ ok: false, error: 'Unknown GET action: ' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  }
}

function doPost(e) {
  try {
    const body = e && e.postData && e.postData.contents
      ? JSON.parse(e.postData.contents)
      : {};
    const action = body.action;
    const auth = body.auth || {};

    if (action === 'authLogin') {
      return jsonResponse_(authLogin(body.role, body.pin, body.judgeId));
    }
    if (action === 'getDisplayData') {
      return jsonResponse_({ ok: true, data: getDisplayData() });
    }
    if (action === 'registerContestant') {
      return jsonResponse_({ ok: true, data: registerContestant(body.payload) });
    }
    if (action === 'submitVote') {
      return jsonResponse_({ ok: true, data: submitVote(body.payload) });
    }
    if (action === 'submitTopupRequest') {
      return jsonResponse_({ ok: true, data: submitTopupRequest(body.payload) });
    }

    // Judge or Admin actions
    if (action === 'getJudgeData') {
      const actor = verifyAuth_(auth, ['admin', 'judge']);
      return jsonResponse_({ ok: true, data: getJudgeData(actor, body.round) });
    }
    if (action === 'saveScore') {
      const actor = verifyAuth_(auth, ['admin', 'judge']);
      return jsonResponse_({ ok: true, data: saveScore(body.payload, actor) });
    }

    // Admin-only actions
    verifyAuth_(auth, ['admin']);

    switch (action) {
      case 'getAdminData':
        return jsonResponse_({ ok: true, data: getAdminData(body.round) });
      case 'saveContestant':
        return jsonResponse_({ ok: true, data: saveContestant(body.payload) });
      case 'deleteContestant':
        return jsonResponse_({ ok: true, data: deleteContestant(body.id) });
      case 'updateContestantStatus':
        return jsonResponse_({ ok: true, data: updateContestantStatus(body.id, body.status) });
      case 'promoteContestants':
        return jsonResponse_({ ok: true, data: promoteContestants(body.payload) });
      case 'saveJudge':
        return jsonResponse_({ ok: true, data: saveJudge(body.payload) });
      case 'deleteJudge':
        return jsonResponse_({ ok: true, data: deleteJudge(body.id) });
      case 'saveCriteria':
        return jsonResponse_({ ok: true, data: saveCriteria(body.payload) });
      case 'updateSettings':
        return jsonResponse_({ ok: true, data: updateSettings(body.payload) });
      case 'calculateResults':
        return jsonResponse_({ ok: true, data: calculateResults(body.round) });
      case 'getVoteAdminData':
        return jsonResponse_({ ok: true, data: getVoteAdminData() });
      case 'generateCoupons':
        return jsonResponse_({ ok: true, data: generateCoupons(body.payload) });
      case 'addManualVote':
        return jsonResponse_({ ok: true, data: addManualVote(body.payload) });
      case 'reviewTopupRequest':
        return jsonResponse_({ ok: true, data: reviewTopupRequest(body.payload) });
      case 'resetCompetitionData':
        return jsonResponse_({ ok: true, data: resetCompetitionData(body.payload) });
      default:
        return jsonResponse_({ ok: false, error: 'Unknown POST action: ' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==========================================
// 3. AUTHENTICATION
// ==========================================

function authLogin(role, pin, judgeId) {
  const settings = getSettingsMap_();
  const cleanPin = String(pin || '').trim();

  if (role === 'admin') {
    if (cleanPin && cleanPin === String(settings.adminPin || '9999')) {
      return { ok: true, data: { role: 'admin', name: 'ผู้ดูแลระบบ (Admin)' } };
    }
    return { ok: false, error: 'รหัส PIN สำหรับ Admin ไม่ถูกต้อง' };
  }

  if (role === 'judge') {
    const judges = getAllRows_(SHEET_NAMES.JUDGES);
    const judge = judges.find(j => j.id === judgeId && isTruthy_(j.active));
    if (!judge) {
      return { ok: false, error: 'ไม่พบข้อมูลกรรมการที่เปิดใช้งาน' };
    }
    if (cleanPin && cleanPin === String(judge.pin || '').trim()) {
      return {
        ok: true,
        data: { role: 'judge', judgeId: judge.id, name: judge.name, judgeRole: judge.role },
      };
    }
    return { ok: false, error: 'รหัส PIN ของกรรมการไม่ถูกต้อง' };
  }

  return { ok: false, error: 'กรุณาระบุบทบาทผู้ใช้งาน' };
}

function verifyAuth_(auth, allowedRoles) {
  if (!auth || !auth.role || allowedRoles.indexOf(auth.role) === -1) {
    throw new Error('ไม่มีสิทธิ์เข้าถึงฟังก์ชันนี้');
  }
  const res = authLogin(auth.role, auth.pin, auth.judgeId);
  if (!res.ok) {
    throw new Error(res.error || 'การยืนยันตัวตนล้มเหลว');
  }
  return res.data;
}

// ==========================================
// 4. PUBLIC DISPLAY DATA (Polled by /singing-live)
// ==========================================

function getDisplayData() {
  const cached = getCacheJson_(CACHE_KEYS.DISPLAY_DATA);
  if (cached) return cached;

  const settings = getSettingsMap_();
  const currentRound = String(settings.currentRound || '1');
  const displayMode = String(settings.displayMode || 'auto');

  const allContestants = getAllRows_(SHEET_NAMES.CONTESTANTS)
    .filter(c => String(c.round) === currentRound)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  const activeJudges = getAllRows_(SHEET_NAMES.JUDGES)
    .filter(j => isTruthy_(j.active));

  const criteria = getAllRows_(SHEET_NAMES.CRITERIA)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  const roundScores = getAllRows_(SHEET_NAMES.SCORES)
    .filter(s => String(s.round) === currentRound);

  const results = calculateResults(currentRound, true);
  const resultMap = {};
  results.forEach(r => { resultMap[r.contestantId] = r; });

  const currentContestant =
    allContestants.find(c => c.status === 'live') ||
    allContestants.find(c => c.status === 'waiting') ||
    allContestants[allContestants.length - 1] ||
    null;

  const nextContestant = allContestants.find(c => c.status === 'waiting' && (!currentContestant || c.id !== currentContestant.id)) || null;

  let currentScores = [];
  let currentTotal = 0;
  let currentAverage = 0;
  let allJudgesScored = false;
  let showCurrentScore = false;

  if (currentContestant) {
    const scoresForCurrent = roundScores.filter(s => s.contestantId === currentContestant.id);
    const scoreByJudge = {};
    scoresForCurrent.forEach(s => { scoreByJudge[s.judgeId] = s; });

    const scoredCount = activeJudges.filter(j => Boolean(scoreByJudge[j.id])).length;
    allJudgesScored = activeJudges.length > 0 && scoredCount === activeJudges.length;

    if (displayMode === 'force_show') {
      showCurrentScore = scoredCount > 0;
    } else if (displayMode === 'force_hide') {
      showCurrentScore = false;
    } else {
      // 'auto': reveal immediately once all active judges have scored
      showCurrentScore = allJudgesScored;
    }

    currentScores = activeJudges.map(j => {
      const s = scoreByJudge[j.id];
      return {
        judgeId: j.id,
        judgeName: j.name,
        judgeRole: j.role,
        hasScored: Boolean(s),
        score: showCurrentScore && s ? Number(s.totalScore) : null,
      };
    });

    const cResult = resultMap[currentContestant.id];
    if (showCurrentScore && cResult) {
      currentTotal = Number(cResult.totalScore || 0);
      currentAverage = Number(cResult.averageScore || 0);
    }
  }

  // Leaderboard only shows contestants whose scores are complete (or all if force_show)
  const leaderboard = results
    .filter(r => displayMode === 'force_show' ? r.scoredJudges > 0 : r.isComplete)
    .filter(() => displayMode !== 'force_hide')
    .sort((a, b) => Number(a.rank) - Number(b.rank));

  const payload = {
    settings: {
      showName: settings.showName || 'เสียงใหม่',
      showSubtitle: settings.showSubtitle || 'THE VOICE OF TOMORROW',
      edition: settings.edition || '2026',
      currentRound,
      roundName: settings.roundName || ('รอบที่ ' + currentRound),
      totalRounds: Number(settings.totalRounds || 3),
      displayMode,
      tickerText: settings.tickerText || '',
    },
    currentContestant,
    nextContestant,
    currentJudges: currentScores,
    currentScoreSummary: {
      showScore: showCurrentScore,
      allJudgesScored,
      scoredJudges: currentScores.filter(j => j.hasScored).length,
      expectedJudges: activeJudges.length,
      totalScore: currentTotal,
      averageScore: currentAverage,
    },
    leaderboard: leaderboard.map((item, idx) => ({
      ...item,
      photoUrl: idx < 3 ? item.photoUrl : '',
    })),
    totalContestantsInRound: allContestants.length,
    criteria,
    popularVote: {
      showVoteOnDisplay: isTruthy_(settings.showVoteOnDisplay),
      awardTitle: settings.awardTitle || 'รางวัลขวัญใจมหาชน',
      standings: isTruthy_(settings.showVoteOnDisplay)
        ? computeVoteStandings_(allContestants).slice(0, 5).map((s, idx) => ({
            ...s,
            photoUrl: idx < 3 ? s.photoUrl : '',
          }))
        : [],
    },
    announcement: buildAnnouncement_(settings, allContestants, resultMap),
    subAwards: buildSubAwards_(settings, allContestants),
    updatedAt: new Date().toISOString(),
  };

  setCacheJson_(CACHE_KEYS.DISPLAY_DATA, payload, 30);
  return payload;
}

function buildSubAwards_(settings, allContestants) {
  const rawList = parseJsonSafe_(settings.subAwardsJson, []);
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const allRows = getAllRows_(SHEET_NAMES.CONTESTANTS);
  return rawList.map(item => {
    const cid = String(item.contestantId || '').trim();
    const c = cid ? (allContestants.find(x => x.id === cid) || allRows.find(x => x.id === cid)) : null;
    return {
      id: String(item.id || ''),
      title: String(item.title || ''),
      contestantId: cid,
      no: c ? String(c.no) : String(item.no || ''),
      name: c ? String(c.name) : String(item.name || ''),
      photoUrl: c ? String(c.photoUrl || '') : '',
      scoreText: String(item.scoreText || ''),
    };
  });
}

function buildAnnouncement_(settings, allContestants, resultMap) {
  const mode = String(settings.announcementMode || 'none');
  if (mode === 'none') {
    return { mode: 'none', title: '', subtitle: '' };
  }
  const title = String(settings.announcementTitle || (mode === 'popular' ? (settings.awardTitle || 'รางวัลขวัญใจมหาชน') : 'ขอแสดงความยินดี'));
  const subtitle = String(settings.announcementSubtitle || (settings.showName ? (settings.showName + ' ' + (settings.edition || '')) : ''));
  if (mode === 'suspense') {
    return { mode: 'suspense', title, subtitle };
  }

  let targetId = String(settings.announcementContestantId || '').trim();
  let scoreText = String(settings.announcementScoreText || '').trim();

  if (mode === 'popular' && !targetId) {
    const standings = computeVoteStandings_(allContestants);
    if (standings[0]) {
      targetId = standings[0].contestantId;
      if (!scoreText) scoreText = '💐 ' + standings[0].votes + ' ดอก';
    }
  }

  const c = allContestants.find(item => item.id === targetId) ||
    getAllRows_(SHEET_NAMES.CONTESTANTS).find(item => item.id === targetId) ||
    null;

  if (!scoreText && c && resultMap[c.id]) {
    scoreText = Number(resultMap[c.id].totalScore || 0).toFixed(1) + ' คะแนน';
  }

  return {
    mode,
    title,
    subtitle,
    contestantId: c ? c.id : '',
    no: c ? String(c.no) : '',
    name: c ? String(c.name) : '',
    song: c ? String(c.song || '') : '',
    artist: c ? String(c.artist || '') : '',
    photoUrl: c ? String(c.photoUrl || '') : '',
    scoreText,
  };
}

// ==========================================
// 5. ADMIN & JUDGE DATA READERS
// ==========================================

function getAdminData(roundParam) {
  const settings = getSettingsMap_();
  const round = String(roundParam || settings.currentRound || '1');
  const contestants = getAllRows_(SHEET_NAMES.CONTESTANTS)
    .sort((a, b) => Number(a.round || 1) - Number(b.round || 1) || Number(a.order || 0) - Number(b.order || 0));
  const judges = getAllRows_(SHEET_NAMES.JUDGES);
  const criteria = getAllRows_(SHEET_NAMES.CRITERIA)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  const scores = getAllRows_(SHEET_NAMES.SCORES)
    .filter(s => String(s.round) === round)
    .map(s => ({
      ...s,
      subScores: parseJsonSafe_(s.subScores, {}),
      totalScore: Number(s.totalScore || 0),
    }));
  const results = calculateResults(round, true);

  return {
    settings,
    round,
    contestants,
    judges,
    criteria,
    scores,
    results,
  };
}

function getJudgeData(actor, roundParam) {
  const settings = getSettingsMap_();
  const round = String(roundParam || settings.currentRound || '1');
  const contestants = getAllRows_(SHEET_NAMES.CONTESTANTS)
    .filter(c => String(c.round) === round)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  const criteria = getAllRows_(SHEET_NAMES.CRITERIA)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  const scores = getAllRows_(SHEET_NAMES.SCORES)
    .filter(s => String(s.round) === round && (!actor.judgeId || s.judgeId === actor.judgeId))
    .map(s => ({
      ...s,
      subScores: parseJsonSafe_(s.subScores, {}),
      totalScore: Number(s.totalScore || 0),
    }));

  return {
    settings: {
      showName: settings.showName,
      currentRound: settings.currentRound,
      roundName: settings.roundName,
      allowJudgeEdit: isTruthy_(settings.allowJudgeEdit),
    },
    round,
    contestants,
    criteria,
    myScores: scores,
  };
}

function getContestants(roundParam) {
  const settings = getSettingsMap_();
  const round = String(roundParam || settings.currentRound || '1');
  return getAllRows_(SHEET_NAMES.CONTESTANTS)
    .filter(c => String(c.round) === round)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
}

// ==========================================
// 6. MUTATIONS (CONTESTANTS, JUDGES, SCORES, SETTINGS)
// ==========================================

function saveContestant(payload) {
  if (!payload || !payload.name) throw new Error('กรุณาระบุชื่อผู้เข้าแข่งขัน');

  const sheet = getSheet_(SHEET_NAMES.CONTESTANTS);
  ensureContestantHeaders_(sheet);
  const rows = getAllRows_(SHEET_NAMES.CONTESTANTS);
  const round = String(payload.round || getSettingsMap_().currentRound || '1');

  let id = payload.id;
  if (!id) {
    id = generateNextId_(rows.map(r => r.id), 'C');
  }

  const rowData = [
    id,
    String(payload.no || padZero_(rows.length + 1, 2)),
    String(payload.name).trim(),
    String(payload.song || '').trim(),
    String(payload.artist || '').trim(),
    round,
    Number(payload.order || rows.length + 1),
    payload.status || 'waiting',
    String(payload.photoUrl || '').trim(),
    String(payload.phone || '').trim(),
  ];

  const existingIndex = rows.findIndex(r => r.id === id);
  if (existingIndex >= 0) {
    sheet.getRange(existingIndex + 2, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  calculateResults(round);
  invalidatePublicCaches_();
  return { id };
}

function registerContestant(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const settings = getSettingsMap_();
    if (String(settings.allowRegistration || 'true').toLowerCase() === 'false') {
      throw new Error('ขณะนี้ปิดรับสมัครแล้ว กรุณาติดต่อผู้จัดงาน');
    }
    if (!payload || !String(payload.name || '').trim()) {
      throw new Error('กรุณากรอกชื่อ-นามสกุลผู้เข้าแข่งขัน');
    }
    if (!String(payload.song || '').trim()) {
      throw new Error('กรุณากรอกชื่อเพลงที่ใช้ประกวด');
    }

    const sheet = getSheet_(SHEET_NAMES.CONTESTANTS);
    ensureContestantHeaders_(sheet);
    const rows = getAllRows_(SHEET_NAMES.CONTESTANTS);
    const round = '1';
    const roundRows = rows.filter(r => String(r.round) === round);

    const id = generateNextId_(rows.map(r => r.id), 'C');
    const nextNoNum = roundRows.reduce((max, r) => Math.max(max, parseInt(r.no, 10) || 0), 0) + 1;
    const no = padZero_(nextNoNum, 2);
    const order = roundRows.reduce((max, r) => Math.max(max, Number(r.order || 0)), 0) + 1;

    const rowData = [
      id,
      no,
      String(payload.name).trim(),
      String(payload.song).trim(),
      String(payload.artist || '').trim(),
      round,
      order,
      'waiting',
      String(payload.photoUrl || '').trim(),
      String(payload.phone || '').trim(),
    ];

    sheet.appendRow(rowData);
    calculateResults(round);
    invalidatePublicCaches_();

    return {
      id,
      no,
      name: rowData[2],
      song: rowData[3],
      artist: rowData[4],
      round,
    };
  } finally {
    lock.releaseLock();
  }
}

function deleteContestant(id) {
  if (!id) throw new Error('กรุณาระบุรหัสผู้เข้าแข่งขัน');
  deleteRowsWhere_(SHEET_NAMES.CONTESTANTS, row => row.id === id);
  deleteRowsWhere_(SHEET_NAMES.SCORES, row => row.contestantId === id);
  const round = String(getSettingsMap_().currentRound || '1');
  calculateResults(round);
  invalidatePublicCaches_();
  return { deleted: id };
}

function updateContestantStatus(id, status) {
  const valid = ['waiting', 'live', 'done'];
  if (valid.indexOf(status) === -1) throw new Error('สถานะไม่ถูกต้อง');

  const sheet = getSheet_(SHEET_NAMES.CONTESTANTS);
  const rows = getAllRows_(SHEET_NAMES.CONTESTANTS);
  const target = rows.find(r => r.id === id);
  if (!target) throw new Error('ไม่พบผู้เข้าแข่งขัน: ' + id);

  const targetRound = String(target.round);

  // If setting a contestant to 'live', mark any currently 'live' contestant in the same round as 'done'
  if (status === 'live') {
    rows.forEach((r, idx) => {
      if (String(r.round) === targetRound && r.status === 'live' && r.id !== id) {
        sheet.getRange(idx + 2, 8).setValue('done');
      }
    });
  }

  const targetIdx = rows.findIndex(r => r.id === id);
  sheet.getRange(targetIdx + 2, 8).setValue(status);
  invalidatePublicCaches_();
  return { id, status };
}

function promoteContestants(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const contestantIds = Array.isArray(payload && payload.contestantIds) ? payload.contestantIds : [];
    const targetRound = String(payload && payload.targetRound || '').trim();
    if (contestantIds.length === 0) throw new Error('กรุณาเลือกผู้เข้าแข่งขันอย่างน้อย 1 คน');
    if (!targetRound) throw new Error('กรุณาระบุรอบเป้าหมาย');

    const sheet = getSheet_(SHEET_NAMES.CONTESTANTS);
    ensureContestantHeaders_(sheet);
    const rows = getAllRows_(SHEET_NAMES.CONTESTANTS);

    const existingIds = rows.map(r => r.id);
    const targetRows = rows.filter(r => String(r.round) === targetRound);
    let nextOrder = targetRows.reduce((max, r) => Math.max(max, Number(r.order || 0)), 0) + 1;

    let promotedCount = 0;
    let skippedCount = 0;

    contestantIds.forEach(cid => {
      const src = rows.find(r => r.id === cid);
      if (!src) return;

      const alreadyInTarget = targetRows.some(
        t => String(t.no) === String(src.no) && String(t.name).trim() === String(src.name).trim()
      );
      if (alreadyInTarget) {
        skippedCount++;
        return;
      }

      const newId = generateNextId_(existingIds, 'C');
      existingIds.push(newId);

      const newRow = [
        newId,
        String(src.no),
        String(src.name).trim(),
        String(src.song || '').trim(),
        String(src.artist || '').trim(),
        targetRound,
        nextOrder++,
        'waiting',
        String(src.photoUrl || '').trim(),
        String(src.phone || '').trim(),
      ];
      sheet.appendRow(newRow);
      targetRows.push({ no: src.no, name: src.name });
      promotedCount++;
    });

    calculateResults(targetRound);
    invalidatePublicCaches_();
    return { promotedCount, skippedCount, targetRound };
  } finally {
    lock.releaseLock();
  }
}

function saveJudge(payload) {
  if (!payload || !payload.name) throw new Error('กรุณาระบุชื่อกรรมการ');
  const sheet = getSheet_(SHEET_NAMES.JUDGES);
  const rows = getAllRows_(SHEET_NAMES.JUDGES);
  const id = payload.id || generateNextId_(rows.map(r => r.id), 'J');

  const rowData = [
    id,
    String(payload.name).trim(),
    String(payload.role || 'JUDGE').trim(),
    String(payload.pin || '1234').trim(),
    payload.active !== undefined ? Boolean(payload.active) : true,
  ];

  const existingIndex = rows.findIndex(r => r.id === id);
  if (existingIndex >= 0) {
    sheet.getRange(existingIndex + 2, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  const round = String(getSettingsMap_().currentRound || '1');
  calculateResults(round);
  invalidatePublicCaches_();
  return { id };
}

function deleteJudge(id) {
  if (!id) throw new Error('กรุณาระบุรหัสกรรมการ');
  deleteRowsWhere_(SHEET_NAMES.JUDGES, row => row.id === id);
  const round = String(getSettingsMap_().currentRound || '1');
  calculateResults(round);
  invalidatePublicCaches_();
  return { deleted: id };
}

function saveCriteria(criteriaList) {
  if (!Array.isArray(criteriaList) || criteriaList.length === 0) {
    throw new Error('ต้องมีเกณฑ์การให้คะแนนอย่างน้อย 1 ข้อ');
  }
  const sheet = getSheet_(SHEET_NAMES.CRITERIA);
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, 4).clearContent();
  }
  const rows = criteriaList.map((c, idx) => [
    c.id || ('CR' + padZero_(idx + 1, 2)),
    String(c.name).trim(),
    Number(c.maxScore || 10),
    Number(c.order || idx + 1),
  ]);
  sheet.getRange(2, 1, rows.length, 4).setValues(rows);
  invalidatePublicCaches_();
  return { count: rows.length };
}

function saveScore(payload, actor) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const settings = getSettingsMap_();
    const round = String(payload.round || settings.currentRound || '1');
    const contestantId = payload.contestantId;
    const judgeId = actor.role === 'judge' ? actor.judgeId : payload.judgeId;

    if (!contestantId || !judgeId) {
      throw new Error('ข้อมูลผู้เข้าแข่งขันหรือกรรมการไม่ครบถ้วน');
    }

    const contestants = getAllRows_(SHEET_NAMES.CONTESTANTS);
    if (!contestants.some(c => c.id === contestantId && String(c.round) === round)) {
      throw new Error('ไม่พบผู้เข้าแข่งขันในรอบนี้');
    }

    const judges = getAllRows_(SHEET_NAMES.JUDGES);
    if (!judges.some(j => j.id === judgeId && isTruthy_(j.active))) {
      throw new Error('ไม่พบกรรมการที่เปิดใช้งาน');
    }

    const criteria = getAllRows_(SHEET_NAMES.CRITERIA);
    const subScores = payload.subScores || {};
    let totalScore = 0;

    criteria.forEach(cr => {
      const val = Number(subScores[cr.id]);
      const max = Number(cr.maxScore);
      if (isNaN(val) || val < 0 || val > max) {
        throw new Error('คะแนน "' + cr.name + '" ต้องอยู่ระหว่าง 0 ถึง ' + max);
      }
      totalScore += val;
    });

    const sheet = getSheet_(SHEET_NAMES.SCORES);
    const rows = getAllRows_(SHEET_NAMES.SCORES);
    const existingIdx = rows.findIndex(
      s => s.contestantId === contestantId && s.judgeId === judgeId && String(s.round) === round
    );

    if (existingIdx >= 0 && actor.role === 'judge' && !isTruthy_(settings.allowJudgeEdit)) {
      throw new Error('ระบบไม่อนุญาตให้กรรมการแก้ไขคะแนนหลังบันทึกแล้ว กรุณาติดต่อ Admin');
    }

    const nowIso = new Date().toISOString();
    const rowData = [
      contestantId,
      judgeId,
      round,
      JSON.stringify(subScores),
      Number(totalScore.toFixed(2)),
      nowIso,
    ];

    if (existingIdx >= 0) {
      sheet.getRange(existingIdx + 2, 1, 1, rowData.length).setValues([rowData]);
    } else {
      sheet.appendRow(rowData);
    }

    const results = calculateResults(round);
    invalidatePublicCaches_();
    return { contestantId, judgeId, round, totalScore, results };
  } finally {
    lock.releaseLock();
  }
}

function updateSettings(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('ข้อมูลการตั้งค่าไม่ถูกต้อง');
  const sheet = getSheet_(SHEET_NAMES.SETTINGS);
  const rows = getAllRows_(SHEET_NAMES.SETTINGS);

  Object.keys(payload).forEach(key => {
    const val = String(payload[key]);
    const idx = rows.findIndex(r => r.key === key);
    if (idx >= 0) {
      sheet.getRange(idx + 2, 2).setValue(val);
    } else {
      sheet.appendRow([key, val]);
      rows.push({ key, value: val });
    }
  });

  if (payload.currentRound) {
    calculateResults(String(payload.currentRound));
  }
  invalidatePublicCaches_();
  return getSettingsMap_();
}

// ==========================================
// 7. RESULTS CALCULATION & RANKING
// ==========================================

function calculateResults(roundParam, readOnlyIfPossible) {
  const settings = getSettingsMap_();
  const round = String(roundParam || settings.currentRound || '1');

  const contestants = getAllRows_(SHEET_NAMES.CONTESTANTS)
    .filter(c => String(c.round) === round);
  const activeJudges = getAllRows_(SHEET_NAMES.JUDGES)
    .filter(j => isTruthy_(j.active));
  const activeJudgeIds = activeJudges.map(j => j.id);
  const expectedJudges = activeJudgeIds.length;

  const criteria = getAllRows_(SHEET_NAMES.CRITERIA)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  const primaryCriterionId = criteria[0] ? criteria[0].id : null;

  const roundScores = getAllRows_(SHEET_NAMES.SCORES)
    .filter(s => String(s.round) === round && activeJudgeIds.indexOf(s.judgeId) >= 0);

  const nowIso = new Date().toISOString();

  const computed = contestants.map(c => {
    const cScores = roundScores.filter(s => s.contestantId === c.id);
    const totalScore = cScores.reduce((sum, s) => sum + Number(s.totalScore || 0), 0);
    const scoredJudges = cScores.length;
    const averageScore = scoredJudges > 0 ? totalScore / scoredJudges : 0;
    const isComplete = expectedJudges > 0 && scoredJudges === expectedJudges;

    // Tie-breaker 1: Primary criterion total (e.g. Vocal score)
    const primaryScore = primaryCriterionId
      ? cScores.reduce((sum, s) => {
          const parsed = parseJsonSafe_(s.subScores, {});
          return sum + Number(parsed[primaryCriterionId] || 0);
        }, 0)
      : 0;

    return {
      round,
      contestantId: c.id,
      no: c.no,
      name: c.name,
      song: c.song,
      artist: c.artist,
      status: c.status,
      photoUrl: c.photoUrl || '',
      order: Number(c.order || 0),
      totalScore: Number(totalScore.toFixed(2)),
      averageScore: Number(averageScore.toFixed(2)),
      primaryScore: Number(primaryScore.toFixed(2)),
      scoredJudges,
      expectedJudges,
      isComplete,
      rank: 0,
      updatedAt: nowIso,
    };
  });

  // Sort: higher totalScore -> higher primaryScore -> lower stage order
  computed.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.primaryScore !== a.primaryScore) return b.primaryScore - a.primaryScore;
    return a.order - b.order;
  });

  let currentRank = 0;
  computed.forEach((item, idx) => {
    if (item.scoredJudges === 0) {
      item.rank = 0;
    } else if (
      idx > 0 &&
      item.totalScore === computed[idx - 1].totalScore &&
      item.primaryScore === computed[idx - 1].primaryScore
    ) {
      item.rank = computed[idx - 1].rank;
    } else {
      currentRank = idx + 1;
      item.rank = currentRank;
    }
  });

  if (!readOnlyIfPossible) {
    const sheet = getSheet_(SHEET_NAMES.RESULTS);
    const existing = getAllRows_(SHEET_NAMES.RESULTS);
    const kept = existing.filter(r => String(r.round) !== round);
    const combined = kept.concat(computed);

    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      sheet.getRange(2, 1, lastRow - 1, 11).clearContent();
    }
    if (combined.length > 0) {
      const rowsToWrite = combined.map(r => [
        r.round,
        r.contestantId,
        r.no,
        r.name,
        r.totalScore,
        r.averageScore,
        r.scoredJudges,
        r.expectedJudges,
        r.isComplete,
        r.rank,
        r.updatedAt,
      ]);
      sheet.getRange(2, 1, rowsToWrite.length, 11).setValues(rowsToWrite);
    }
  }

  return computed;
}

// ==========================================
// 8. HELPERS
// ==========================================

function ensureContestantHeaders_(sheet) {
  const headers = sheet.getRange(1, 1, 1, 10).getValues()[0];
  if (!String(headers[8] || '').trim()) {
    sheet.getRange(1, 9).setValue('photoUrl');
  }
  if (!String(headers[9] || '').trim()) {
    sheet.getRange(1, 10).setValue('phone');
  }
}

function getSheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(name);
  if (!sheet) throw new Error('ไม่พบแท็บ "' + name + '" กรุณารัน setupSheets() ก่อน');
  return sheet;
}

function getAllRows_(sheetName) {
  const sheet = getSheet_(sheetName);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0].map(h => String(h).trim());
  if (sheetName === SHEET_NAMES.CONTESTANTS && (!headers[8] || !headers[9])) {
    ensureContestantHeaders_(sheet);
    if (!headers[8]) headers[8] = 'photoUrl';
    if (!headers[9]) headers[9] = 'phone';
  }
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (row.every(cell => cell === '' || cell === null)) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = row[idx];
    });
    rows.push(obj);
  }
  return rows;
}

function deleteRowsWhere_(sheetName, predicate) {
  const sheet = getSheet_(sheetName);
  const rows = getAllRows_(sheetName);
  for (let i = rows.length - 1; i >= 0; i--) {
    if (predicate(rows[i])) {
      sheet.deleteRow(i + 2);
    }
  }
}

function getSettingsMap_() {
  const rows = getAllRows_(SHEET_NAMES.SETTINGS);
  const map = {};
  rows.forEach(r => {
    if (r.key) map[String(r.key).trim()] = r.value;
  });
  return map;
}

function generateNextId_(existingIds, prefix) {
  let maxNum = 0;
  existingIds.forEach(id => {
    const match = String(id || '').match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  return prefix + padZero_(maxNum + 1, 3);
}

function padZero_(num, len) {
  return String(num).padStart(len, '0');
}

function isTruthy_(val) {
  return val === true || String(val).toLowerCase() === 'true' || val === 1;
}

function parseJsonSafe_(str, fallback) {
  if (typeof str === 'object' && str !== null) return str;
  try {
    return JSON.parse(str);
  } catch (e) {
    return fallback;
  }
}

// ==========================================
// 9. POPULAR VOTE, COUPONS & TOP-UP SYSTEM
// ==========================================

function ensureVoteSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSheet_(ss, SHEET_NAMES.VOTES, [
    'id', 'contestantId', 'mode', 'points', 'deviceId', 'couponCode', 'note', 'createdAt',
  ], []);
  const couponSheet = ensureSheet_(ss, SHEET_NAMES.VOTE_COUPONS, [
    'code', 'points', 'used', 'usedByContestantId', 'usedAt', 'note', 'phoneLast4', 'remainingPoints',
  ], []);
  const cHeaders = couponSheet.getRange(1, 1, 1, 8).getValues()[0];
  if (!String(cHeaders[6] || '').trim()) couponSheet.getRange(1, 7).setValue('phoneLast4');
  if (!String(cHeaders[7] || '').trim()) couponSheet.getRange(1, 8).setValue('remainingPoints');

  ensureSheet_(ss, SHEET_NAMES.TOPUPS, [
    'id', 'buyerName', 'phone', 'amount', 'points', 'slipUrl', 'status', 'couponCode', 'createdAt',
  ], []);
}

function computeVoteStandings_(contestantsList) {
  ensureVoteSheets_();
  const settings = getSettingsMap_();
  const currentRound = String(settings.currentRound || '1');
  const contestants = contestantsList || getAllRows_(SHEET_NAMES.CONTESTANTS)
    .filter(c => String(c.round) === currentRound)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  const votes = getAllRows_(SHEET_NAMES.VOTES);
  const voteTotals = {};
  votes.forEach(v => {
    const cid = String(v.contestantId || '');
    voteTotals[cid] = (voteTotals[cid] || 0) + Number(v.points || 0);
  });

  return contestants
    .map(c => ({
      contestantId: c.id,
      no: String(c.no),
      name: c.name,
      song: c.song,
      photoUrl: c.photoUrl || '',
      votes: voteTotals[c.id] || 0,
    }))
    .sort((a, b) => b.votes - a.votes);
}

function getVoteData() {
  const cached = getCacheJson_(CACHE_KEYS.VOTE_DATA);
  if (cached) return cached;

  ensureVoteSheets_();
  const settings = getSettingsMap_();
  const currentRound = String(settings.currentRound || '1');
  const contestants = getAllRows_(SHEET_NAMES.CONTESTANTS)
    .filter(c => String(c.round) === currentRound)
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  const standings = computeVoteStandings_(contestants);
  const result = {
    voteEnabled: settings.voteEnabled === undefined ? true : isTruthy_(settings.voteEnabled),
    voteMode: String(settings.voteMode || 'both'),
    awardTitle: String(settings.awardTitle || 'รางวัลขวัญใจมหาชน'),
    showVoteOnDisplay: isTruthy_(settings.showVoteOnDisplay),
    bankName: String(settings.bankName || ''),
    bankAccountNo: String(settings.bankAccountNo || ''),
    bankAccountName: String(settings.bankAccountName || ''),
    votePricePerPoint: Number(settings.votePricePerPoint || 10),
    contestants,
    standings,
  };
  setCacheJson_(CACHE_KEYS.VOTE_DATA, result, 30);
  return result;
}

function submitVote(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureVoteSheets_();
    const settings = getSettingsMap_();
    if (settings.voteEnabled !== undefined && !isTruthy_(settings.voteEnabled)) {
      throw new Error('ขณะนี้ปิดรับโหวตแล้ว');
    }

    const voteMode = String(settings.voteMode || 'both');
    const mode = payload && payload.mode === 'coupon' ? 'coupon' : 'free';
    if (voteMode === 'free' && mode === 'coupon') {
      throw new Error('รอบนี้เปิดเฉพาะการโหวตฟรีเท่านั้น');
    }
    if (voteMode === 'coupon' && mode === 'free') {
      throw new Error('รอบนี้เปิดเฉพาะการโหวตด้วยรหัสคูปองเท่านั้น');
    }

    const contestantId = String(payload && payload.contestantId || '').trim();
    if (!contestantId) throw new Error('กรุณาเลือกผู้เข้าแข่งขัน');

    const votesSheet = getSheet_(SHEET_NAMES.VOTES);
    const nowIso = new Date().toISOString();

    if (mode === 'free') {
      const deviceId = String(payload && payload.deviceId || '').trim();
      if (!deviceId) throw new Error('ไม่พบรหัสอุปกรณ์สำหรับการโหวตฟรี');
      const existingVotes = getAllRows_(SHEET_NAMES.VOTES);
      if (existingVotes.some(v => v.mode === 'free' && String(v.deviceId) === deviceId)) {
        throw new Error('อุปกรณ์นี้ใช้สิทธิ์โหวตฟรีไปแล้ว (สามารถใช้รหัสคูปองโหวตเพิ่มได้)');
      }
      votesSheet.appendRow([
        'V' + Date.now(),
        contestantId,
        'free',
        1,
        deviceId,
        '',
        'Free vote',
        nowIso,
      ]);
      invalidatePublicCaches_();
      return { ok: true, addedPoints: 1, standings: computeVoteStandings_() };
    }

    // Coupon mode (supports partial/split flower sending)
    const rawCode = String(payload && payload.couponCode || '').trim().toUpperCase();
    if (!rawCode) throw new Error('กรุณากรอกรหัสคูปอง');

    const couponSheet = getSheet_(SHEET_NAMES.VOTE_COUPONS);
    const coupons = getAllRows_(SHEET_NAMES.VOTE_COUPONS);
    const idx = coupons.findIndex(c => String(c.code || '').trim().toUpperCase() === rawCode);
    if (idx < 0) throw new Error('ไม่พบรหัสคูปอง "' + rawCode + '"');

    const totalPoints = Number(coupons[idx].points || 1);
    const hasRemainingCol = coupons[idx].remainingPoints !== '' && coupons[idx].remainingPoints !== undefined;
    const currentRemaining = hasRemainingCol
      ? Number(coupons[idx].remainingPoints)
      : (isTruthy_(coupons[idx].used) ? 0 : totalPoints);

    if (currentRemaining <= 0 || isTruthy_(coupons[idx].used)) {
      throw new Error('รหัสคูปองนี้ใช้ดอกไม้ครบจำนวนแล้ว');
    }

    const requestedSend = payload && payload.sendPoints ? Math.floor(Number(payload.sendPoints)) : currentRemaining;
    if (isNaN(requestedSend) || requestedSend < 1) {
      throw new Error('กรุณาระบุจำนวนดอกไม้อย่างน้อย 1 ดอก');
    }
    if (requestedSend > currentRemaining) {
      throw new Error('คูปองนี้เหลือดอกไม้เพียง ' + currentRemaining + ' ดอก');
    }

    const newRemaining = currentRemaining - requestedSend;
    const isFinished = newRemaining === 0;
    couponSheet.getRange(idx + 2, 3, 1, 3).setValues([[isFinished, contestantId, nowIso]]);
    couponSheet.getRange(idx + 2, 8).setValue(newRemaining);

    votesSheet.appendRow([
      'V' + Date.now(),
      contestantId,
      'coupon',
      requestedSend,
      String(payload.deviceId || ''),
      rawCode,
      'Coupon vote (' + requestedSend + ' flowers)',
      nowIso,
    ]);

    invalidatePublicCaches_();
    return {
      ok: true,
      addedPoints: requestedSend,
      remainingPoints: newRemaining,
      standings: computeVoteStandings_(),
    };
  } finally {
    lock.releaseLock();
  }
}

function submitTopupRequest(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureVoteSheets_();
    if (!payload || !String(payload.buyerName || '').trim()) {
      throw new Error('กรุณาระบุชื่อผู้โอน / ผู้ซื้อคูปอง');
    }
    const points = Math.max(1, Number(payload.points || 1));
    const amount = Math.max(0, Number(payload.amount || 0));
    const id = 'TOP' + String(Date.now()).slice(-6);
    const sheet = getSheet_(SHEET_NAMES.TOPUPS);
    sheet.appendRow([
      id,
      String(payload.buyerName).trim(),
      String(payload.phone || '').trim(),
      amount,
      points,
      String(payload.slipUrl || '').trim(),
      'pending',
      '',
      new Date().toISOString(),
    ]);
    return { id, status: 'pending' };
  } finally {
    lock.releaseLock();
  }
}

function getVoteAdminData() {
  ensureVoteSheets_();
  const standings = computeVoteStandings_();
  const coupons = getAllRows_(SHEET_NAMES.VOTE_COUPONS).reverse();
  const topups = getAllRows_(SHEET_NAMES.TOPUPS).reverse();
  return { standings, coupons, topups };
}

function lookupVoterCoupons(last4Raw) {
  ensureVoteSheets_();
  const last4 = String(last4Raw || '').replace(/\D/g, '').slice(-4);
  if (last4.length !== 4) {
    throw new Error('กรุณากรอกเลขท้ายเบอร์โทร 4 ตัว');
  }

  const coupons = getAllRows_(SHEET_NAMES.VOTE_COUPONS);
  const activeCoupons = [];
  let totalRemaining = 0;

  coupons.forEach(c => {
    const cLast4 = String(c.phoneLast4 || '').replace(/\D/g, '').slice(-4);
    if (cLast4 !== last4) return;
    const totalPts = Number(c.points || 1);
    const hasRem = c.remainingPoints !== '' && c.remainingPoints !== undefined;
    const rem = hasRem ? Number(c.remainingPoints) : (isTruthy_(c.used) ? 0 : totalPts);
    if (rem > 0 && !isTruthy_(c.used)) {
      totalRemaining += rem;
      activeCoupons.push({
        code: String(c.code),
        points: totalPts,
        remainingPoints: rem,
        phoneLast4: cLast4,
        used: false,
        note: String(c.note || ''),
      });
    }
  });

  const topups = getAllRows_(SHEET_NAMES.TOPUPS);
  const pendingTopups = topups
    .filter(t => t.status === 'pending' && String(t.phone || '').replace(/\D/g, '').slice(-4) === last4)
    .map(t => ({
      id: String(t.id),
      buyerName: String(t.buyerName || ''),
      amount: Number(t.amount || 0),
      points: Number(t.points || 0),
      status: String(t.status),
    }));

  return { totalRemaining, activeCoupons, pendingTopups };
}

function generateCoupons(payload) {
  ensureVoteSheets_();
  const count = Math.min(100, Math.max(1, Number(payload && payload.count || 1)));
  const points = Math.max(1, Number(payload && payload.points || 1));
  const note = String(payload && payload.note || 'Admin generated').trim();
  const phoneLast4 = String(payload && payload.phoneLast4 || '').replace(/\D/g, '').slice(-4);
  const sheet = getSheet_(SHEET_NAMES.VOTE_COUPONS);
  const existing = getAllRows_(SHEET_NAMES.VOTE_COUPONS).map(c => String(c.code));

  const created = [];
  const rowsToAppend = [];
  for (let i = 0; i < count; i++) {
    let code = '';
    do {
      code = 'VT-' + Math.random().toString(36).substring(2, 7).toUpperCase();
    } while (existing.indexOf(code) >= 0);
    existing.push(code);
    rowsToAppend.push([code, points, false, '', '', note, phoneLast4, points]);
    created.push({ code, points, remainingPoints: points, phoneLast4, used: false, note });
  }
  const startRow = sheet.getLastRow() + 1;
  sheet.getRange(startRow, 1, rowsToAppend.length, 8).setValues(rowsToAppend);
  return { created };
}

function addManualVote(payload) {
  ensureVoteSheets_();
  const contestantId = String(payload && payload.contestantId || '').trim();
  const points = Number(payload && payload.points || 0);
  if (!contestantId || !points) throw new Error('กรุณาระบุผู้เข้าแข่งขันและจำนวนคะแนน');
  const sheet = getSheet_(SHEET_NAMES.VOTES);
  sheet.appendRow([
    'V' + Date.now(),
    contestantId,
    'manual',
    points,
    '',
    '',
    String(payload.note || 'Admin manual vote').trim(),
    new Date().toISOString(),
  ]);
  invalidatePublicCaches_();
  return { standings: computeVoteStandings_() };
}

function reviewTopupRequest(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureVoteSheets_();
    const id = String(payload && payload.id || '').trim();
    const decision = payload && payload.decision === 'approved' ? 'approved' : 'rejected';
    const sheet = getSheet_(SHEET_NAMES.TOPUPS);
    const rows = getAllRows_(SHEET_NAMES.TOPUPS);
    const idx = rows.findIndex(r => r.id === id);
    if (idx < 0) throw new Error('ไม่พบคำขอเติมคูปอง');
    if (rows[idx].status !== 'pending') throw new Error('รายการนี้ถูกดำเนินการไปแล้ว');

    let couponCode = '';
    if (decision === 'approved') {
      const phoneLast4 = String(rows[idx].phone || '').replace(/\D/g, '').slice(-4);
      const gen = generateCoupons({
        count: 1,
        points: Number(rows[idx].points || 1),
        phoneLast4,
        note: 'Topup ' + id + ' (' + rows[idx].buyerName + ')',
      });
      couponCode = gen.created[0].code;
    }

    sheet.getRange(idx + 2, 7, 1, 2).setValues([[decision, couponCode]]);
    return { id, status: decision, couponCode };
  } finally {
    lock.releaseLock();
  }
}

function resetCompetitionData(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureVoteSheets_();
    const includeVotes = !payload || payload.includeVotes !== false;
    const sheetsToClear = [
      SHEET_NAMES.CONTESTANTS,
      SHEET_NAMES.SCORES,
      SHEET_NAMES.RESULTS,
    ];
    if (includeVotes) {
      sheetsToClear.push(SHEET_NAMES.VOTES, SHEET_NAMES.VOTE_COUPONS, SHEET_NAMES.TOPUPS);
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    sheetsToClear.forEach(name => {
      const sheet = ss.getSheetByName(name);
      if (!sheet) return;
      const lastRow = sheet.getLastRow();
      const lastCol = sheet.getLastColumn();
      if (lastRow > 1 && lastCol > 0) {
        sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
      }
    });

    updateSettings({ currentRound: '1', roundName: 'รอบคัดเลือก' });
    invalidatePublicCaches_();

    return { clearedSheets: sheetsToClear, currentRound: '1' };
  } finally {
    lock.releaseLock();
  }
}
