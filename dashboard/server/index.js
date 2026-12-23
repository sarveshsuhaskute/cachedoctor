// Starts the dashboard. Normally run with: npm run dashboard
import path from "node:path";
import { projectRoot } from "../../tracer/build.js";
import { createApp } from "./app.js";

const PORT = Number(process.env.PORT ?? 4100);
const { app } = createApp({ workFolder: path.join(projectRoot, "build", "dashboard-work") });

// 127.0.0.1 means this Mac only. Other devices on the network cannot connect.
const server = app.listen(PORT, "127.0.0.1", (error) => {
  if (error) {
    console.error(error.code === "EADDRINUSE" ? `Port ${PORT} is in use. Try: PORT=4200 npm run dashboard` : error.message);
    process.exit(1);
  }
  console.log(`CacheDoctor dashboard: http://localhost:${server.address().port}`);
  console.log("It compiles and runs the C code you give it, so only run code you trust. Press Ctrl+C to stop.");
});
