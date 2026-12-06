const get = (selector) => document.querySelector(selector);

export function createViewerUI(destinations) {
  const panel = get('#viewport');
  const home = get('#home');
  const pin = get('#marker');
  const visit = get('#visit');
  const status = get('#status');
  const featureName = get('#feature-name');
  const mapMode = get('#map-mode');
  const hint = get('#hint');
  const airportButton = get('#visit-airport');
  const hillButton = get('#visit-hill');
  const pickers = {
    a1: get('#view-picker'),
    airport: get('#airport-picker'),
    hill: get('#hill-picker'),
  };

  function message(text = '') {
    status.textContent = text;
    status.hidden = !text;
  }

  function update(mode, destination, ready) {
    const inDetail = mode === 'detail';
    const place = destinations[destination];
    panel.dataset.mode = mode;
    home.disabled = !ready || mode === 'overview';
    visit.disabled = !ready || mode === 'loading';
    featureName.textContent = place.name;
    for (const button of [airportButton, hillButton]) {
      button.hidden = mode !== 'overview';
      button.disabled = !ready;
    }
    for (const [key, picker] of Object.entries(pickers)) {
      picker.hidden = !inDetail || key !== destination;
    }
    visit.textContent = inDetail
      ? 'Về toàn cảnh'
      : mode === 'loading'
        ? 'Đang mở mô hình…'
        : 'Khám phá đồi A1';
    mapMode.textContent = inDetail ? place.mapLabel : 'TOÀN CẢNH · CAO ĐỘ ×2,2';
    hint.textContent = inDetail
      ? place.hint
      : 'Chọn một địa điểm trên sa bàn để xem mô hình chi tiết.';
  }

  function selectPreset(destination, view) {
    for (const button of pickers[destination].querySelectorAll(
      'button[data-view]'
    )) {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    }
  }

  function enablePresets(destination, enabled) {
    for (const button of pickers[destination].querySelectorAll(
      'button[data-view]'
    )) {
      button.disabled = !enabled;
    }
  }

  function bind({ enter, leave, visitCurrent, view, zoom }) {
    pin.addEventListener('click', () => enter('a1'));
    airportButton.addEventListener('click', () => enter('airport'));
    hillButton.addEventListener('click', () => enter('hill'));
    home.addEventListener('click', leave);
    visit.addEventListener('click', visitCurrent);
    for (const [key, picker] of Object.entries(pickers)) {
      for (const button of picker.querySelectorAll('button[data-view]')) {
        button.addEventListener('click', () =>
          view(key, button.dataset.view, button.textContent)
        );
      }
    }
    if (zoom) {
      get('#zoom-in').addEventListener('click', () => zoom(0.75));
      get('#zoom-out').addEventListener('click', () => zoom(1.33));
    }
  }

  function showPreviewHelp() {
    panel.dataset.preview = 'true';
    get('.view-help').textContent =
      'Ảnh xem trước · Mở trên trình duyệt hỗ trợ WebGL để xoay 3D';
  }

  return {
    panel,
    home,
    pin,
    message,
    update,
    selectPreset,
    enablePresets,
    bind,
    showPreviewHelp,
  };
}
