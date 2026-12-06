import { fetchModelJson } from './assets.js';

const mainLabels = new Set(['doc-lap', 'him-lam', 'san-bay', 'hong-cum']);
const coordinateStatus = {
  'di-tich': 'Mốc địa lý hiện nay',
  vung: 'Mốc đại diện vùng',
  uoc: 'Vị trí ước định',
  cum: 'Chưa đặt mốc riêng',
};

function fold(value) {
  return value
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function createPlaceCatalog() {
  const get = (id) => document.getElementById(id);
  const sector = get('sector');
  const search = get('place-search');
  const list = get('place-list');
  const pins = get('extra-pins');
  const markers = [];
  let rows;
  let activePlace = 'a1';
  let viewer;

  function renderList() {
    if (!rows) return;
    const query = fold(search.value.trim());
    const buttons = [];
    for (const row of rows) {
      if (sector.value && row.sector !== sector.value) continue;
      if (!fold(`${row.name} ${row.alias}`).includes(query)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.place = row.id;
      button.textContent = row.name;
      button.setAttribute('aria-current', String(row.id === activePlace));
      button.addEventListener('click', () => select(row, true));
      buttons.push(button);
    }
    list.replaceChildren(
      ...(buttons.length ? buttons : ['Không tìm thấy địa điểm.'])
    );
  }

  function select(row, moveCamera) {
    if (!row) return;
    activePlace = row.id;
    get('place-name').textContent = row.name;
    get('place-facts').textContent = [
      row.alias,
      row.alt ? `≈ ${row.alt} m tại mốc theo DEM` : '',
      coordinateStatus[row.quality],
    ]
      .filter(Boolean)
      .join(' · ');
    get('place-note').textContent = row.note;
    for (const button of list.querySelectorAll('button[data-place]')) {
      button.setAttribute(
        'aria-current',
        String(button.dataset.place === activePlace)
      );
    }
    for (const marker of markers) {
      marker.node.setAttribute(
        'aria-current',
        String(marker.row.id === activePlace)
      );
    }
    if (moveCamera) viewer?.showPlace(row);
    viewer?.refreshMarkers();
  }

  async function load() {
    try {
      const data = await fetchModelJson('places.json');
      rows = data.places;
      get('elevation-credit').textContent =
        `CAO ĐỘ THAM CHIẾU · ${data.elevationMin}–${data.elevationMax.toLocaleString('vi-VN')} m trong khung DEM`;
      for (const row of rows) {
        if (typeof row.x !== 'number' || row.id === 'a1') continue;
        const node = document.createElement('button');
        node.type = 'button';
        node.className = 'map-point';
        node.classList.toggle('major', mainLabels.has(row.id));
        node.dataset.quality = row.quality;
        node.title = row.name;
        node.setAttribute('aria-label', row.name);
        node.hidden = true;
        const label = document.createElement('span');
        label.textContent = row.name;
        node.append(label);
        pins.append(node);
        node.addEventListener('click', () => select(row, true));
        markers.push({ row, node });
      }
      renderList();
      select(
        rows.find((row) => row.id === activePlace),
        false
      );
    } catch (error) {
      console.warn('Không tải được danh mục địa điểm.', error);
      list.textContent = 'Chưa tải được danh mục địa điểm.';
    }
  }

  sector.addEventListener('change', () => {
    renderList();
    viewer?.refreshMarkers();
  });
  search.addEventListener('input', renderList);

  return {
    load,
    connect(controller) {
      viewer = controller;
    },
    selectById(id) {
      activePlace = id;
      select(
        rows?.find((row) => row.id === id),
        false
      );
    },
    get hasSectorFilter() {
      return Boolean(sector.value);
    },
    positionMarkers(project, allowed, close = false) {
      const selectedSector = sector.value;
      for (const { row, node } of markers) {
        const scoped = !selectedSector || row.sector === selectedSector;
        const show =
          allowed &&
          scoped &&
          (mainLabels.has(row.id) || close || row.id === activePlace);
        const position = show ? project(row) : null;
        node.hidden =
          !position ||
          position.x < 1 ||
          position.x > 99 ||
          position.y < 2 ||
          position.y > 96 ||
          position.z > 1;
        if (!node.hidden) {
          node.style.left = `${position.x}%`;
          node.style.top = `${position.y}%`;
        }
      }
    },
  };
}
