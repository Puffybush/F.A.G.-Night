/** @OnlyCurrentDoc */
/*
  F.A.G. Night stats: the Google Sheet side.
  Paste this whole file into Extensions > Apps Script in the stats Google Sheet,
  run "setup" once, then Deploy > New deployment > Web app
  (Execute as: Me, Who has access: Anyone). The app talks to the web app's URL.

  The Sheet stays readable and hand-editable:
    Plays    one row per game: players "Cale, Chris", winners "Chris",
             scores "Chris=212; Cale=187", team result "won" or "lost",
             places (finishing order) "Chris=1; Cale=2"
    Players  everyone who has joined a game night, with the day they were added
    Settings B1 holds the group code
    Saves    campaign progress shared by everyone: one row per item (a campaign
             game's session and notes, the Elder Scrolls log, the Nemesis tracker).
             Long values carry on into the next columns.
    History  earlier versions kept whenever a save replaced someone else's change,
             so nothing is lost
*/

var PLAY_HEADER = ['id', 'date', 'game', 'kind', 'mode', 'players', 'winners', 'scores',
                   'team result', 'logged by', 'logged at', 'closes at', 'places'];
var OPEN_HOURS = 24;

function setup() {
  var ss = SpreadsheetApp.getActive();
  var plays = ss.getSheetByName('Plays') || ss.insertSheet('Plays');
  if (plays.getLastRow() === 0) plays.appendRow(PLAY_HEADER);
  plays.getRange('A:M').setNumberFormat('@');
  if (!plays.getRange(1, 13).getValue()) plays.getRange(1, 13).setValue('places');
  plays.setFrozenRows(1);
  var players = ss.getSheetByName('Players') || ss.insertSheet('Players');
  if (players.getLastRow() === 0) players.appendRow(['name', 'added']);
  players.getRange('A:B').setNumberFormat('@');
  players.setFrozenRows(1);
  var settings = ss.getSheetByName('Settings') || ss.insertSheet('Settings');
  if (!settings.getRange('A1').getValue()) {
    settings.getRange('A1').setValue('Group code');
    settings.getRange('B1').setNumberFormat('@').setValue('changeme');
  }
  var saves = ss.getSheetByName('Saves') || ss.insertSheet('Saves');
  if (saves.getLastRow() === 0) saves.appendRow(['key', 'rev', 'saved at', 'saved by', 'value']);
  saves.getRange('A:Z').setNumberFormat('@');
  saves.setFrozenRows(1);
  var hist = ss.getSheetByName('History') || ss.insertSheet('History');
  if (hist.getLastRow() === 0) hist.appendRow(['key', 'rev', 'kept at', 'why', 'value']);
  hist.getRange('A:Z').setNumberFormat('@');
  hist.setFrozenRows(1);
  var first = ss.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
}

function doGet(e) { return out_(handle_((e && e.parameter) || {})); }

function doPost(e) {
  var body = {};
  try { body = JSON.parse(e.postData.contents); } catch (x) {}
  return out_(handle_(body));
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(p) {
  var ss = SpreadsheetApp.getActive();
  var settings = ss.getSheetByName('Settings');
  if (!settings) return { ok: false, error: 'setup' };
  var code = String(settings.getRange('B1').getValue()).trim().toLowerCase();
  if (!code || String(p.code || '').trim().toLowerCase() !== code) return { ok: false, error: 'code' };
  if (p.action === 'data') return read_();
  if (p.action === 'saves') return saves_();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (p.action === 'log') return log_(p.play || {});
    if (p.action === 'score') return score_(p);
    if (p.action === 'delete') return delete_(p);
    if (p.action === 'addPlayer') return addPlayer_(p);
    if (p.action === 'save') return save_(p);
  } finally {
    lock.releaseLock();
  }
  return { ok: false, error: 'action' };
}

function text_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}

function list_(s) { return text_(s).split(',').map(function (x) { return x.trim(); }).filter(String); }

function scores_(s) {
  var o = {};
  text_(s).split(';').forEach(function (part) {
    var i = part.indexOf('=');
    if (i < 1) return;
    var n = part.slice(0, i).trim(), v = Number(part.slice(i + 1).trim());
    if (n && isFinite(v)) o[n] = v;
  });
  return o;
}

function scoreText_(o) {
  return Object.keys(o).map(function (n) { return n + '=' + o[n]; }).join('; ');
}

function rows_() {
  var sh = SpreadsheetApp.getActive().getSheetByName('Plays');
  var last = sh.getLastRow();
  return { sheet: sh, values: last < 2 ? [] : sh.getRange(2, 1, last - 1, PLAY_HEADER.length).getValues() };
}

function read_() {
  var plays = rows_().values.filter(function (r) { return text_(r[0]) && text_(r[2]); }).map(function (r) {
    return {
      id: text_(r[0]), date: text_(r[1]), game: text_(r[2]), kind: text_(r[3]) || 'board',
      mode: text_(r[4]) || 'versus', players: list_(r[5]), winners: list_(r[6]), scores: scores_(r[7]),
      team: text_(r[8]).toLowerCase(), by: text_(r[9]), at: text_(r[10]), closes: text_(r[11]),
      places: scores_(r[12])
    };
  });
  var psh = SpreadsheetApp.getActive().getSheetByName('Players');
  var plast = psh.getLastRow();
  var rows = plast < 2 ? [] : psh.getRange(2, 1, plast - 1, 2).getValues().filter(function (r) { return text_(r[0]); });
  var players = rows.map(function (r) { return text_(r[0]); });
  var info = rows.map(function (r) { return { name: text_(r[0]), added: text_(r[1]) }; });
  return { ok: true, players: players, info: info, plays: plays, now: new Date().toISOString() };
}

function clean_(s, max) { return String(s == null ? '' : s).replace(/[,;=\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 60); }

function log_(play) {
  var id = clean_(play.id, 40), game = clean_(play.game, 120);
  var players = (play.players || []).map(function (n) { return clean_(n, 40); }).filter(String);
  if (!id || !game || !players.length) return { ok: false, error: 'missing' };
  var data = rows_();
  for (var i = 0; i < data.values.length; i++) if (text_(data.values[i][0]) === id) return { ok: true, dup: true };
  var mode = play.mode === 'team' ? 'team' : 'versus';
  var winners = mode === 'team' ? [] : (play.winners || []).map(function (n) { return clean_(n, 40); }).filter(function (n) { return players.indexOf(n) >= 0; });
  var sc = {};
  if (mode === 'versus' && play.scores) Object.keys(play.scores).forEach(function (n) {
    var c = clean_(n, 40), v = Number(play.scores[n]);
    if (players.indexOf(c) >= 0 && isFinite(v) && String(play.scores[n]).trim() !== '') sc[c] = v;
  });
  var pl = {};
  if (mode === 'versus' && play.places) Object.keys(play.places).forEach(function (n) {
    var c = clean_(n, 40), v = Number(play.places[n]);
    if (players.indexOf(c) >= 0 && v >= 1 && v <= players.length && Math.floor(v) === v) pl[c] = v;
  });
  var now = new Date();
  var date = /^\d{4}-\d{2}-\d{2}$/.test(play.date) ? play.date : Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  data.sheet.appendRow([id, date, game, play.kind === 'video' ? 'video' : 'board', mode, players.join(', '),
    winners.join(', '), scoreText_(sc), mode === 'team' ? (play.team === 'won' ? 'won' : 'lost') : '',
    clean_(play.by, 40), now.toISOString(), new Date(now.getTime() + OPEN_HOURS * 3600e3).toISOString(), scoreText_(pl)]);
  if (!data.sheet.getRange(1, 13).getValue()) data.sheet.getRange(1, 13).setValue('places');
  var psh = SpreadsheetApp.getActive().getSheetByName('Players');
  var plast = psh.getLastRow();
  var known = plast < 2 ? [] : psh.getRange(2, 1, plast - 1, 1).getValues().map(function (r) { return text_(r[0]).toLowerCase(); });
  players.forEach(function (n) {
    if (known.indexOf(n.toLowerCase()) < 0) { psh.appendRow([n, date]); known.push(n.toLowerCase()); }
  });
  return { ok: true };
}

function find_(id) {
  var data = rows_();
  for (var i = 0; i < data.values.length; i++) if (text_(data.values[i][0]) === String(id)) return { sheet: data.sheet, row: i + 2, values: data.values[i] };
  return null;
}

function isOpen_(r) {
  var c = Date.parse(text_(r.values[11]));
  return isFinite(c) && Date.now() < c;
}

function score_(p) {
  var r = find_(p.id);
  if (!r) return { ok: false, error: 'gone' };
  if (!isOpen_(r)) return { ok: false, error: 'closed' };
  var name = clean_(p.name, 40), v = Number(p.score);
  if (list_(r.values[5]).indexOf(name) < 0 || !isFinite(v) || String(p.score).trim() === '') return { ok: false, error: 'missing' };
  var sc = scores_(r.values[7]);
  sc[name] = v;
  r.sheet.getRange(r.row, 8).setValue(scoreText_(sc));
  return { ok: true };
}

function delete_(p) {
  var r = find_(p.id);
  if (!r) return { ok: true };
  if (!isOpen_(r)) return { ok: false, error: 'closed' };
  r.sheet.deleteRow(r.row);
  return { ok: true };
}

function addPlayer_(p) {
  var name = clean_(p.name, 40);
  if (!name) return { ok: false, error: 'missing' };
  var psh = SpreadsheetApp.getActive().getSheetByName('Players');
  var plast = psh.getLastRow();
  var known = plast < 2 ? [] : psh.getRange(2, 1, plast - 1, 1).getValues().map(function (r) { return text_(r[0]).toLowerCase(); });
  if (known.indexOf(name.toLowerCase()) >= 0) return { ok: true, dup: true };
  psh.appendRow([name, Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd')]);
  return { ok: true };
}


/* ---------- shared saves (campaign progress) ---------- */
var CHUNK = 45000, MAX_VALUE = 900000, HIST_KEEP = 1500;

function savesSheet_() {
  var ss = SpreadsheetApp.getActive();
  return { saves: ss.getSheetByName('Saves'), hist: ss.getSheetByName('History') };
}

function joinValue_(row) { return row.slice(4).map(text_).join(''); }

function splitValue_(v) {
  var out = [];
  for (var i = 0; i < v.length; i += CHUNK) out.push(v.slice(i, i + CHUNK));
  return out.length ? out : [''];
}

function saveRows_(sh) {
  var last = sh.getLastRow(), cols = Math.max(sh.getLastColumn(), 5);
  return last < 2 ? [] : sh.getRange(2, 1, last - 1, cols).getValues();
}

function saves_() {
  var sh = savesSheet_().saves;
  if (!sh) return { ok: false, error: 'setup' };
  var out = {};
  saveRows_(sh).forEach(function (r) {
    var k = text_(r[0]);
    if (k) out[k] = { rev: Number(r[1]) || 0, at: text_(r[2]), by: text_(r[3]), v: joinValue_(r) };
  });
  return { ok: true, saves: out };
}

function keep_(hist, key, rev, why, v) {
  if (!hist) return;
  var row = [key, String(rev), new Date().toISOString(), why].concat(splitValue_(v));
  hist.getRange(hist.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]);
  var extra = hist.getLastRow() - 1 - HIST_KEEP;
  if (extra > 0) hist.deleteRows(2, extra);
}

function save_(p) {
  var sh = savesSheet_();
  if (!sh.saves) return { ok: false, error: 'setup' };
  var by = clean_(p.by || '', 40), items = (p.items || []).slice(0, 200), revs = {};
  var rows = saveRows_(sh.saves), at = {};
  rows.forEach(function (r, i) { var k = text_(r[0]); if (k) at[k] = i; });
  items.forEach(function (it) {
    var key = String(it.key || '').slice(0, 200), v = String(it.value == null ? '' : it.value);
    if (!key || v.length > MAX_VALUE) return;
    if (it.backup) { keep_(sh.hist, key, it.base || 0, 'copy from a device that had its own version', v); return; }
    var i = at[key], rev = 1;
    if (i != null) {
      var old = joinValue_(rows[i]), cur = Number(rows[i][1]) || 0;
      if (old === v) { revs[key] = cur; return; }
      if (Number(it.base || 0) !== cur) keep_(sh.hist, key, cur, 'replaced by a change from another device', old);
      rev = cur + 1;
      var width = rows[i].length;
      sh.saves.getRange(i + 2, 1, 1, width).clearContent();
    }
    var row = [key, String(rev), new Date().toISOString(), by].concat(splitValue_(v));
    var r = i != null ? i + 2 : sh.saves.getLastRow() + 1;
    sh.saves.getRange(r, 1, 1, row.length).setNumberFormat('@').setValues([row]);
    if (i == null) { at[key] = rows.length; rows.push(row); } else rows[i] = row;
    revs[key] = rev;
  });
  return { ok: true, revs: revs };
}
