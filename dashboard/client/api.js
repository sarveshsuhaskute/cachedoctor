async function call(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error("Cannot reach the CacheDoctor server. Is it still running?");
  }
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}

const post = (url, data) =>
  call(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });

export const getSetup = () => call("/api/setup");
export const analyse = (code, defines, config) => post("/api/analyse", { code, defines, config });
export const verify = (before, after, defines) => post("/api/verify", { before, after, defines });
