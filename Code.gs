function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    switch (body.action) {
      case 'collectors':      return json_(getCollectors_());
      case 'leaderboard':     return json_(getLeaderboard_());
      case 'order':           return json_(placeOrder_(body));
      case 'addCollector':    return json_(addCollector_(body));
      case 'removeCollector': return json_(removeCollector_(body));
      default:                return json_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

// Example helper using the sheet; adapt names to your spreadsheet
function getCollectors_() {
  const sh = SpreadsheetApp.getActive().getSheetByName('Collectors');
  const rows = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 0), 1)
    .getValues().flat().filter(String);
  return { ok: true, rows };
}