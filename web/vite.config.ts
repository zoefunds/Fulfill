import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        home: page("./index.html"),
        agreements: page("./agreements.html"),
        demo: page("./demo/index.html"),
        faucet: page("./faucet/index.html"),
        profile: page("./profile/index.html"),
        newOrder: page("./orders/new/index.html"),
        order: page("./order.html"),
        deliveries: page("./deliveries.html"),
      },
    },
  },
});
