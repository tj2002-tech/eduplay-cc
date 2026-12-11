/* EduPlay local progress layer
 * 规则：进度只存在本机浏览器的 localStorage，不上传服务器、不需要账号。
 * 用法：
 *   1. 页面引入 js/progress.js（在游戏脚本之前即可，无依赖）
 *   2. 一局结束时调用 EduProgress.record(gameId, {score, correct, total,
 *      wrongWords: [{word, meaning}]})
 *   3. 点读类游戏调用 EduProgress.recordExposure(gameId, word, meaning)
 *   4. 学习记录页用 EduProgress.get() / getWrongWords() / removeWrongWord() / clearAll()
 * 注意：注释里不得出现字面的 script 结束标签（与 i18n.js 相同的原因）。
 * 所有存储操作都做 try/catch：localStorage 不可用时静默失败，绝不影响游戏。
 *
 * 数据结构（key: eduplay_progress_v1）：
 * {
 *   version: 1,
 *   createdAt: ISO 时间, updatedAt: ISO 时间,
 *   games: { [gameId]: {plays, bestScore, totalCorrect, totalQuestions, lastPlayed} },
 *   wrongWords: { [word小写]: {word, meaning, misses, lastMissed, games: [gameId]} },
 *   seenWords:  { [word小写]: {word, meaning, taps, lastSeen} },
 *   daily: { 'YYYY-MM-DD': 当天完成局数 }
 * }
 * 以后若做账号云同步，这份结构可直接作为同步载荷（version 字段用于迁移）。
 */
(function () {
  'use strict';
  var STORAGE_KEY = 'eduplay_progress_v1';
  var MAX_WRONG = 500;
  var MAX_SEEN = 1000;
  var MAX_DAILY = 400;

  function nowISO() { return new Date().toISOString(); }

  function todayKey(d) {
    d = d || new Date();
    var m = String(d.getMonth() + 1); if (m.length < 2) m = '0' + m;
    var day = String(d.getDate()); if (day.length < 2) day = '0' + day;
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function emptyData() {
    var t = nowISO();
    return {
      version: 1,
      createdAt: t,
      updatedAt: t,
      games: {},
      wrongWords: {},
      seenWords: {},
      daily: {}
    };
  }

  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function num(v) { v = Number(v); return isFinite(v) && v > 0 ? Math.floor(v) : 0; }

  function load() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyData();
      var d = JSON.parse(raw);
      if (!isObj(d)) return emptyData();
      var base = emptyData();
      base.createdAt = typeof d.createdAt === 'string' ? d.createdAt : base.createdAt;
      base.updatedAt = typeof d.updatedAt === 'string' ? d.updatedAt : base.updatedAt;
      if (isObj(d.games)) base.games = d.games;
      if (isObj(d.wrongWords)) base.wrongWords = d.wrongWords;
      if (isObj(d.seenWords)) base.seenWords = d.seenWords;
      if (isObj(d.daily)) base.daily = d.daily;
      return base;
    } catch (e) {
      return emptyData();
    }
  }

  function save(data) {
    try {
      data.updatedAt = nowISO();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  }

  function prune(map, max, timeField) {
    var keys = Object.keys(map);
    if (keys.length <= max) return;
    keys.sort(function (a, b) {
      var ta = (map[a] && map[a][timeField]) || '';
      var tb = (map[b] && map[b][timeField]) || '';
      return ta < tb ? -1 : (ta > tb ? 1 : 0);
    });
    var excess = keys.length - max;
    for (var i = 0; i < excess; i++) delete map[keys[i]];
  }

  function pruneDaily(daily) {
    var keys = Object.keys(daily).sort();
    var excess = keys.length - MAX_DAILY;
    for (var i = 0; i < excess; i++) delete daily[keys[i]];
  }

  function gameEntry(data, gameId) {
    if (!isObj(data.games[gameId])) {
      data.games[gameId] = { plays: 0, bestScore: 0, totalCorrect: 0, totalQuestions: 0, lastPlayed: null };
    }
    return data.games[gameId];
  }

  function addWrongWord(data, gameId, word, meaning) {
    if (typeof word !== 'string') return;
    word = word.trim();
    if (!word) return;
    var key = word.toLowerCase();
    var entry = data.wrongWords[key];
    if (!isObj(entry)) {
      entry = { word: word, meaning: '', misses: 0, lastMissed: null, games: [] };
      data.wrongWords[key] = entry;
    }
    if (typeof meaning === 'string' && meaning.trim()) entry.meaning = meaning.trim();
    entry.misses = num(entry.misses) + 1;
    entry.lastMissed = nowISO();
    if (!Array.isArray(entry.games)) entry.games = [];
    if (gameId && entry.games.indexOf(gameId) === -1) entry.games.push(gameId);
  }

  /* 一局结束时记录：score 分数，correct 答对数，total 总题数，
   * wrongWords 本局答错的词 [{word, meaning}]（可省略）。 */
  function record(gameId, opts) {
    try {
      if (typeof gameId !== 'string' || !gameId) return false;
      opts = isObj(opts) ? opts : {};
      var data = load();
      var g = gameEntry(data, gameId);
      var total = num(opts.total);
      var correct = Math.min(num(opts.correct), total);
      g.plays = num(g.plays) + 1;
      g.bestScore = Math.max(num(g.bestScore), num(opts.score));
      g.totalCorrect = num(g.totalCorrect) + correct;
      g.totalQuestions = num(g.totalQuestions) + total;
      g.lastPlayed = nowISO();
      var today = todayKey();
      data.daily[today] = num(data.daily[today]) + 1;
      pruneDaily(data.daily);
      if (Array.isArray(opts.wrongWords)) {
        var seenThisRound = {};
        opts.wrongWords.forEach(function (w) {
          if (!isObj(w) || typeof w.word !== 'string') return;
          var key = w.word.trim().toLowerCase();
          if (!key || seenThisRound[key]) return;
          seenThisRound[key] = true;
          addWrongWord(data, gameId, w.word, w.meaning);
        });
        prune(data.wrongWords, MAX_WRONG, 'lastMissed');
      }
      return save(data);
    } catch (e) {
      return false;
    }
  }

  /* 点读类游戏：记录孩子点读过的词（不算对错、不计局数）。 */
  function recordExposure(gameId, word, meaning) {
    try {
      if (typeof word !== 'string' || !word.trim()) return false;
      var data = load();
      var key = word.trim().toLowerCase();
      var entry = data.seenWords[key];
      if (!isObj(entry)) {
        entry = { word: word.trim(), meaning: '', taps: 0, lastSeen: null };
        data.seenWords[key] = entry;
      }
      if (typeof meaning === 'string' && meaning.trim()) entry.meaning = meaning.trim();
      entry.taps = num(entry.taps) + 1;
      entry.lastSeen = nowISO();
      if (typeof gameId === 'string' && gameId) {
        var g = gameEntry(data, gameId);
        g.lastPlayed = nowISO();
      }
      prune(data.seenWords, MAX_SEEN, 'lastSeen');
      return save(data);
    } catch (e) {
      return false;
    }
  }

  function get() {
    return load();
  }

  /* 错词列表：错得多的在前，其次最近错的在前。 */
  function getWrongWords() {
    var data = load();
    return Object.keys(data.wrongWords).map(function (k) { return data.wrongWords[k]; })
      .filter(isObj)
      .sort(function (a, b) {
        if (num(b.misses) !== num(a.misses)) return num(b.misses) - num(a.misses);
        var ta = a.lastMissed || '', tb = b.lastMissed || '';
        return ta < tb ? 1 : (ta > tb ? -1 : 0);
      });
  }

  function removeWrongWord(word) {
    try {
      if (typeof word !== 'string') return false;
      var data = load();
      var key = word.trim().toLowerCase();
      if (!data.wrongWords[key]) return false;
      delete data.wrongWords[key];
      return save(data);
    } catch (e) {
      return false;
    }
  }

  function clearAll() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* 连续学习天数：从今天（今天没玩则从昨天）往前数有记录的天数。 */
  function streak(data) {
    data = data || load();
    var daily = isObj(data.daily) ? data.daily : {};
    var cursor = new Date();
    if (!daily[todayKey(cursor)]) cursor.setDate(cursor.getDate() - 1);
    var count = 0;
    while (daily[todayKey(cursor)]) {
      count++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }

  function summary() {
    var data = load();
    var plays = 0, correct = 0, questions = 0;
    Object.keys(data.games).forEach(function (id) {
      var g = data.games[id];
      if (!isObj(g)) return;
      plays += num(g.plays);
      correct += num(g.totalCorrect);
      questions += num(g.totalQuestions);
    });
    return {
      totalPlays: plays,
      totalCorrect: correct,
      totalQuestions: questions,
      accuracy: questions ? Math.round(correct / questions * 100) : null,
      streakDays: streak(data),
      wrongCount: Object.keys(data.wrongWords).length,
      seenCount: Object.keys(data.seenWords).length,
      playedToday: num(data.daily[todayKey()])
    };
  }

  window.EduProgress = {
    record: record,
    recordExposure: recordExposure,
    get: get,
    getWrongWords: getWrongWords,
    removeWrongWord: removeWrongWord,
    clearAll: clearAll,
    streak: streak,
    summary: summary,
    todayKey: todayKey
  };
})();
