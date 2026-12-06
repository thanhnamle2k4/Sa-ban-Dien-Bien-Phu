import './styles.css';
import { destinations } from './destinations.js';
import { createPlaceCatalog } from './place-catalog.js';
import { mountPreview } from './preview-viewer.js';
import { createViewerUI } from './viewer-ui.js';

async function start() {
  const ui = createViewerUI(destinations);
  const catalog = createPlaceCatalog();
  void catalog.load();

  try {
    const { mountWebGL } = await import('./webgl/viewer.js');
    await mountWebGL(ui, catalog);
  } catch (error) {
    console.warn('Không mở được sa bàn 3D, chuyển sang ảnh xem trước.', error);
    mountPreview(ui, catalog);
  }
}

void start();
