export function modelUrl(filename) {
  return new URL(`./models/${filename}`, document.baseURI).href;
}

export async function fetchModelFile(filename) {
  const response = await fetch(modelUrl(filename));
  if (!response.ok) {
    throw new Error(`Không tải được ${filename} (HTTP ${response.status}).`);
  }
  return response;
}

export async function fetchModelJson(filename) {
  return (await fetchModelFile(filename)).json();
}
